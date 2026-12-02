/**
 * Windows Desktop UI Automation (UIA) Bridge module for GangNiagaBot
 *
 * Implements native desktop automation primitives for Malaysian SME applications
 * (AutoCount Accounting, SQL Accounting, Excel, Bukku, POS systems).
 *
 * Architecture:
 * 1. Connects to GangNiaga WebBridge HTTP daemon at http://127.0.0.1:10087
 * 2. Cascades with graceful fallback to .NET System.Windows.Automation (PowerShell UIA)
 * 3. Supports headless tool registration and test mocking
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sharedUiaElementCache, type UiaElementCache } from "../memory/runtime";
import {
  type HookPerformanceTracker,
  sharedHookPerformanceTracker,
} from "../telemetry/product";

export interface DesktopBridgeOptions {
  webBridgeUrl?: string;
  apiKey?: string;
  timeoutMs?: number;
  customFetch?: typeof fetch;
  customPowerShellRunner?: (
    script: string,
    timeoutMs: number,
  ) => Promise<{
    success: boolean;
    stdout: string;
    stderr: string;
    exitCode: number;
  }>;
  uiaCache?: UiaElementCache;
  hookTracker?: HookPerformanceTracker;
}

export interface DesktopActionResult<T = unknown> {
  ok: boolean;
  action: string;
  windowTitle: string;
  source: "webbridge" | "powershell" | "mock";
  data?: T;
  error?: string;
  details?: Record<string, unknown>;
}

export interface ClickElementResult {
  clicked: boolean;
  method: string;
  selector: string;
  label?: string;
  controlName?: string;
  automationId?: string;
  controlType?: string;
  handle?: number;
}

export interface TypeTextResult {
  typed: boolean;
  method: string;
  selector: string;
  text: string;
  controlName?: string;
  automationId?: string;
}

export interface ReadTableResult {
  headers: string[];
  rows: (string | number)[][];
  rowCount: number;
  columnCount: number;
}

export interface CaptureWindowResult {
  bounds: { x: number; y: number; width: number; height: number };
  handle?: number;
  image: string; // Data URL or base64
}

export interface FocusWindowResult {
  focused: boolean;
  handle?: number;
  processId?: number;
}

export interface ObserveWindowElement {
  selectorKey: string;
  controlName?: string;
  automationId?: string;
  controlType?: string;
  value?: string;
  bounds?: { x: number; y: number; width: number; height: number };
}

export interface ObserveWindowResult {
  observed: boolean;
  cacheHit: boolean;
  elements: ObserveWindowElement[];
  handle?: number;
}

export interface PostActionExpectation {
  selector?: string;
  expectedText?: string;
  expectedControlName?: string;
  expectedExists?: boolean;
}

export interface PostActionVerificationResult {
  verified: boolean;
  checkedSelector?: string;
  observedValue?: string;
  observedControlName?: string;
  reason?: string;
}

export type DesktopBatchStep =
  | { kind: "focus" }
  | {
      kind: "click";
      selector: string;
      label?: string;
      verify?: boolean | PostActionExpectation;
    }
  | {
      kind: "type";
      selector: string;
      text: string;
      verify?: boolean | PostActionExpectation;
    }
  | { kind: "read"; tableSelector?: string }
  | { kind: "wait"; ms: number };

export interface DesktopBatchOptions {
  stopOnError?: boolean;
  forceObserve?: boolean;
  verifyAll?: boolean;
  callTimeoutMs?: number;
}

export interface DesktopBatchStepOutcome {
  index: number;
  kind: DesktopBatchStep["kind"];
  ok: boolean;
  verified?: boolean;
  error?: string;
  verification?: PostActionVerificationResult;
  data?: unknown;
}

export interface DesktopBatchResult {
  phase: "verify";
  totalSteps: number;
  completedSteps: number;
  observedCount: number;
  cacheHit: boolean;
  steps: DesktopBatchStepOutcome[];
}

const PS_UIA_PREAMBLE = [
  "$ErrorActionPreference = 'Stop'",
  "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
  "Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes",
].join("\n");

const PS_ENV_ALLOWLIST = [
  "SystemRoot",
  "WINDIR",
  "PATH",
  "TEMP",
  "TMP",
  "USERPROFILE",
  "PATHEXT",
  "COMSPEC",
] as const;

const MAX_PS_OUTPUT_BYTES = 2 * 1024 * 1024;

function buildSafePowerShellEnv(): NodeJS.ProcessEnv {
  const safeEnv: NodeJS.ProcessEnv = {};
  for (const key of PS_ENV_ALLOWLIST) {
    const val = process.env[key];
    if (val !== undefined) {
      safeEnv[key] = val;
    }
  }
  return safeEnv;
}

function psStringExpr(value: string): string {
  const b64 = Buffer.from(value, "utf8").toString("base64");
  return `[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${b64}'))`;
}

/**
 * Emits a structured, non-secret diagnostic note for silent catch boundaries.
 * Never logs credentials, API keys, personal paths, or payload data. Only
 * component, event, action/stage and error type/message are recorded.
 */
function uiaDiagnostic(event: string, detail: Record<string, unknown>): void {
  console.debug(
    JSON.stringify({
      component: "desktop-uia",
      event,
      ...detail,
    }),
  );
}

function resolveWebBridgeApiKey(): string {
  if (process.env.GANGNIAGA_API_KEY) {
    return process.env.GANGNIAGA_API_KEY;
  }
  const candidates = [
    process.env.GANGNIAGA_WEBBRIDGE_AUTH_PATH?.trim(),
    process.env.WEBBRIDGE_AUTH_FILE?.trim() ||
      path.join(os.homedir(), ".webbridge-auth.json"),
  ].filter((p): p is string => Boolean(p));
  for (const authPath of candidates) {
    try {
      if (fs.existsSync(authPath)) {
        const data = JSON.parse(fs.readFileSync(authPath, "utf8"));
        if (typeof data?.apiKey === "string") {
          return data.apiKey;
        }
      }
    } catch (err) {
      uiaDiagnostic("webbridge_auth_file_read_failed", {
        errorName: err instanceof Error ? err.name : String(err),
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      // Ignore fallback errors when reading local auth file; no credentials are logged.
    }
  }
  return "";
}

export class DesktopUIABridge {
  private webBridgeUrl: string;
  private apiKey: string;
  private timeoutMs: number;
  private customFetch?: typeof fetch;
  private customPowerShellRunner?: DesktopBridgeOptions["customPowerShellRunner"];
  private uiaCache: UiaElementCache;
  private hookTracker: HookPerformanceTracker;

  constructor(options: DesktopBridgeOptions = {}) {
    this.webBridgeUrl =
      options.webBridgeUrl ||
      process.env.GANGNIAGA_WEBBRIDGE_URL ||
      "http://127.0.0.1:10087";
    this.apiKey = options.apiKey ?? resolveWebBridgeApiKey();
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.customFetch = options.customFetch;
    this.customPowerShellRunner = options.customPowerShellRunner;
    this.uiaCache = options.uiaCache ?? sharedUiaElementCache;
    this.hookTracker = options.hookTracker ?? sharedHookPerformanceTracker;
  }

  private async finalizeMutation<T>(
    windowTitle: string,
    result: DesktopActionResult<T>,
    verify: boolean | PostActionExpectation | undefined,
    defaultExpectation: PostActionExpectation,
    fallbackError: string,
    timeout: number,
  ): Promise<DesktopActionResult<T>> {
    if (result.ok) {
      this.uiaCache.invalidateWindow(windowTitle);
      if (verify) {
        const expectation: PostActionExpectation =
          verify === true ? defaultExpectation : verify;
        const check = await this.verifyPostAction(
          windowTitle,
          expectation,
          timeout,
        );
        result.details = {
          ...(result.details ?? {}),
          verification: check.data,
        };
        if (!check.ok) {
          result.ok = false;
          result.error = check.data?.reason ?? check.error ?? fallbackError;
        }
      }
    }
    return result;
  }

  /**
   * Clicks native Windows UI controls in SME apps (AutoCount, SQL Accounting, Excel, POS).
   */
  async clickElement(
    windowTitle: string,
    selector: string,
    label?: string,
    callTimeoutMs?: number,
    verify?: boolean | PostActionExpectation,
  ): Promise<DesktopActionResult<ClickElementResult>> {
    const timeout = callTimeoutMs ?? this.timeoutMs;
    const finish = (result: DesktopActionResult<ClickElementResult>) =>
      this.finalizeMutation(
        windowTitle,
        result,
        verify,
        { selector },
        "POST_CLICK_VERIFICATION_FAILED",
        timeout,
      );

    // 1. Attempt via GangNiaga WebBridge
    const bridgeResult = await this.callWebBridge<ClickElementResult>(
      "desktop_click_element",
      { windowTitle, selector, label },
      timeout,
    );
    if (bridgeResult.attempted && bridgeResult.result) {
      return finish(bridgeResult.result);
    }

    // 2. Fallback to PowerShell UIAutomation
    const script = `
${PS_UIA_PREAMBLE}

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Click {
    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, int dwExtraInfo);
    public const uint MOUSEEVENTF_LEFTDOWN = 0x02;
    public const uint MOUSEEVENTF_LEFTUP = 0x04;
}
"@ -ErrorAction SilentlyContinue

$title = ${psStringExpr(windowTitle)}
$sel = ${psStringExpr(selector)}
$lbl = ${label ? psStringExpr(label) : "$null"}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)

$win = $null
foreach ($w in $wins) {
    try {
        if ($w.Current.Name -match [regex]::Escape($title)) {
            $win = $w
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}

if (-not $win) {
    @{ ok = $false; error = "WINDOW_NOT_FOUND: $title" } | ConvertTo-Json -Compress
    exit 0
}

$descendants = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
$target = $null

foreach ($el in $descendants) {
    try {
        $c = $el.Current
        if ($sel -and ($c.AutomationId -eq $sel -or $c.Name -eq $sel -or $c.ClassName -eq $sel)) {
            $target = $el
            break
        }
        if ($lbl -and $c.Name -eq $lbl) {
            $target = $el
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}

if (-not $target) {
    foreach ($el in $descendants) {
        try {
            $c = $el.Current
            if ($sel -and ($c.AutomationId -match [regex]::Escape($sel) -or $c.Name -match [regex]::Escape($sel))) {
                $target = $el
                break
            }
        } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
    }
}

if (-not $target) {
    @{ ok = $false; error = "CONTROL_NOT_FOUND: $sel (label: $lbl)" } | ConvertTo-Json -Compress
    exit 0
}

$method = "unknown"
$pattern = $null
if ($target.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) {
    $pattern.Invoke()
    $method = "InvokePattern"
} elseif ($target.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$pattern)) {
    $pattern.Toggle()
    $method = "TogglePattern"
} elseif ($target.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$pattern)) {
    $pattern.Select()
    $method = "SelectionItemPattern"
} else {
    $rect = $target.Current.BoundingRectangle
    $cx = [int]($rect.X + ($rect.Width / 2))
    $cy = [int]($rect.Y + ($rect.Height / 2))
    [Win32Click]::SetCursorPos($cx, $cy)
    [Win32Click]::mouse_event([Win32Click]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
    [System.Threading.Thread]::Sleep(50)
    [Win32Click]::mouse_event([Win32Click]::MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
    $method = "MouseCoordinateClick"
}

@{
    ok = $true
    action = "desktop_click_element"
    windowTitle = $win.Current.Name
    data = @{
        clicked = $true
        method = $method
        selector = $sel
        label = $lbl
        controlName = $target.Current.Name
        automationId = $target.Current.AutomationId
        controlType = $target.Current.ControlType.ProgrammaticName
        handle = $win.Current.NativeWindowHandle
    }
} | ConvertTo-Json -Compress
`;

    return finish(
      await this.runPowerShellFallback<ClickElementResult>(
        "desktop_click_element",
        windowTitle,
        script,
        timeout,
      ),
    );
  }

  /**
   * Inputs text into focused controls.
   */
  async typeText(
    windowTitle: string,
    selector: string,
    text: string,
    callTimeoutMs?: number,
    verify?: boolean | PostActionExpectation,
  ): Promise<DesktopActionResult<TypeTextResult>> {
    const timeout = callTimeoutMs ?? this.timeoutMs;
    const finish = (result: DesktopActionResult<TypeTextResult>) =>
      this.finalizeMutation(
        windowTitle,
        result,
        verify,
        { selector, expectedText: text },
        "POST_TYPE_VERIFICATION_FAILED",
        timeout,
      );

    // 1. Attempt via GangNiaga WebBridge
    const bridgeResult = await this.callWebBridge<TypeTextResult>(
      "desktop_type_text",
      { windowTitle, selector, text },
      timeout,
    );
    if (bridgeResult.attempted && bridgeResult.result) {
      return finish(bridgeResult.result);
    }

    // 2. Fallback to PowerShell UIAutomation
    const script = `
${PS_UIA_PREAMBLE}
Add-Type -AssemblyName System.Windows.Forms

$title = ${psStringExpr(windowTitle)}
$sel = ${psStringExpr(selector)}
$val = ${psStringExpr(text)}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)

$win = $null
foreach ($w in $wins) {
    try {
        if ($w.Current.Name -match [regex]::Escape($title)) {
            $win = $w
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}

if (-not $win) {
    @{ ok = $false; error = "WINDOW_NOT_FOUND: $title" } | ConvertTo-Json -Compress
    exit 0
}

$descendants = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
$target = $null
foreach ($el in $descendants) {
    try {
        $c = $el.Current
        if ($c.AutomationId -eq $sel -or $c.Name -eq $sel -or $c.ClassName -eq $sel) {
            $target = $el
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}

if (-not $target) {
    @{ ok = $false; error = 'Target element not found for typing' } | ConvertTo-Json -Compress
    exit 0
}

$method = "unknown"
$pattern = $null
if ($target.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$pattern) -and -not $pattern.Current.IsReadOnly) {
    $pattern.SetValue($val)
    $method = "ValuePattern"
} else {
    try { $target.SetFocus() } catch {
        # Diagnostic: focusing the target may throw; fall back to SendKeys without focus.
    }
    $escapedVal = [regex]::Replace($val, '([+^%~(){}[]])', '{$1}')
    [System.Windows.Forms.SendKeys]::SendWait($escapedVal)
    $method = "SendKeys"
}

@{
    ok = $true
    action = "desktop_type_text"
    windowTitle = $win.Current.Name
    data = @{
        typed = $true
        method = $method
        selector = $sel
        text = $val
        controlName = $target.Current.Name
        automationId = $target.Current.AutomationId
    }
} | ConvertTo-Json -Compress
`;

    return finish(
      await this.runPowerShellFallback<TypeTextResult>(
        "desktop_type_text",
        windowTitle,
        script,
        timeout,
      ),
    );
  }

  /**
   * Extracts grid/table records (e.g. general journal, invoices).
   */
  async readTable(
    windowTitle: string,
    tableSelector?: string,
    callTimeoutMs?: number,
  ): Promise<DesktopActionResult<ReadTableResult>> {
    const timeout = callTimeoutMs ?? this.timeoutMs;

    // 1. Attempt via GangNiaga WebBridge
    const bridgeResult = await this.callWebBridge<ReadTableResult>(
      "desktop_read_table",
      { windowTitle, tableSelector },
      timeout,
    );
    if (bridgeResult.attempted && bridgeResult.result) {
      return bridgeResult.result;
    }

    // 2. Fallback to PowerShell UIAutomation
    const script = `
${PS_UIA_PREAMBLE}

$title = ${psStringExpr(windowTitle)}
$tblSel = ${tableSelector ? psStringExpr(tableSelector) : "$null"}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)

$win = $null
foreach ($w in $wins) {
    try {
        if ($w.Current.Name -match [regex]::Escape($title)) {
            $win = $w
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}

if (-not $win) {
    @{ ok = $false; error = "WINDOW_NOT_FOUND: $title" } | ConvertTo-Json -Compress
    exit 0
}

$descendants = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
$table = $null

if ($tblSel) {
    foreach ($el in $descendants) {
        try {
            $c = $el.Current
            if ($c.AutomationId -eq $tblSel -or $c.Name -eq $tblSel -or $c.ClassName -eq $tblSel) {
                $table = $el
                break
            }
        } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
    }
}

if (-not $table) {
    foreach ($el in $descendants) {
        try {
            $type = $el.Current.ControlType.ProgrammaticName
            if ($type -eq "ControlType.Table" -or $type -eq "ControlType.DataGrid" -or $type -eq "ControlType.List") {
                $table = $el
                break
            }
        } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
    }
}

$headers = @()
$rows = @()

if ($table) {
    $tblPattern = $null
    $gridPattern = $null
    if ($table.TryGetCurrentPattern([System.Windows.Automation.TablePattern]::Pattern, [ref]$tblPattern)) {
        foreach ($hdr in $tblPattern.Current.GetColumnHeaders()) {
            $headers += $hdr.Current.Name
        }
    }

    if ($table.TryGetCurrentPattern([System.Windows.Automation.GridPattern]::Pattern, [ref]$gridPattern)) {
        $rc = [Math]::Min($gridPattern.Current.RowCount, 100)
        $cc = $gridPattern.Current.ColumnCount
        for ($r = 0; $r -lt $rc; $r++) {
            $rowVals = @()
            for ($c = 0; $c -lt $cc; $c++) {
                $cell = $gridPattern.GetItem($r, $c)
                $cellVal = ""
                if ($cell) {
                    $vPattern = $null
                    if ($cell.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vPattern)) {
                        $cellVal = $vPattern.Current.Value
                    } else {
                        $cellVal = $cell.Current.Name
                    }
                }
                $rowVals += $cellVal
            }
            $rows += ,@($rowVals)
        }
    } else {
        $rowItems = $table.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
        foreach ($ri in $rowItems) {
            $rowVals = @()
            $cells = $ri.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
            if ($cells.Count -gt 0) {
                foreach ($cell in $cells) {
                    $rowVals += $cell.Current.Name
                }
            } else {
                $rowVals += $ri.Current.Name
            }
            $rows += ,@($rowVals)
            if ($rows.Count -ge 100) { break }
        }
    }
}

$colCount = 0
if ($headers.Count -gt 0) {
    $colCount = $headers.Count
} elseif ($rows.Count -gt 0) {
    $colCount = $rows[0].Count
}

@{
    ok = $true
    action = "desktop_read_table"
    windowTitle = $win.Current.Name
    data = @{
        headers = $headers
        rows = $rows
        rowCount = $rows.Count
        columnCount = $colCount
    }
} | ConvertTo-Json -Depth 5 -Compress
`;

    return this.runPowerShellFallback<ReadTableResult>(
      "desktop_read_table",
      windowTitle,
      script,
      timeout,
    );
  }

  /**
   * Captures screenshot with bounding coordinates.
   */
  async captureWindow(
    windowTitle: string,
    callTimeoutMs?: number,
  ): Promise<DesktopActionResult<CaptureWindowResult>> {
    const timeout = callTimeoutMs ?? this.timeoutMs;

    // 1. Attempt via GangNiaga WebBridge
    const bridgeResult = await this.callWebBridge<CaptureWindowResult>(
      "desktop_capture_window",
      { windowTitle },
      timeout,
    );
    if (bridgeResult.attempted && bridgeResult.result) {
      return bridgeResult.result;
    }

    // 2. Fallback to PowerShell UIAutomation + System.Drawing
    const script = `
${PS_UIA_PREAMBLE}
Add-Type -AssemblyName System.Drawing

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Capture {
    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }
}
"@ -ErrorAction SilentlyContinue

$title = ${psStringExpr(windowTitle)}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)

$matched = $null
foreach ($w in $wins) {
    try {
        if ($w.Current.Name -match [regex]::Escape($title)) {
            $matched = $w
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}

if (-not $matched) {
    @{ ok = $false; error = "WINDOW_NOT_FOUND: $title" } | ConvertTo-Json -Compress
    exit 0
}

$rect = $matched.Current.BoundingRectangle
$x = [int]$rect.X
$y = [int]$rect.Y
$w = [int]$rect.Width
$h = [int]$rect.Height

if ($w -le 0 -or $h -le 0) {
    $r = New-Object Win32Capture+RECT
    [Win32Capture]::GetWindowRect([IntPtr]$matched.Current.NativeWindowHandle, [ref]$r)
    $x = $r.Left
    $y = $r.Top
    $w = $r.Right - $r.Left
    $h = $r.Bottom - $r.Top
}

if ($w -le 0) { $w = 800 }
if ($h -le 0) { $h = 600 }

$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($x, $y, 0, 0, $bmp.Size)

$ms = New-Object System.IO.MemoryStream
$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
$b64 = [Convert]::ToBase64String($ms.ToArray())

$g.Dispose()
$bmp.Dispose()
$ms.Dispose()

@{
    ok = $true
    action = "desktop_capture_window"
    windowTitle = $matched.Current.Name
    data = @{
        bounds = @{ x = $x; y = $y; width = $w; height = $h }
        handle = $matched.Current.NativeWindowHandle
        image = "data:image/png;base64,$b64"
    }
} | ConvertTo-Json -Compress
`;

    return this.runPowerShellFallback<CaptureWindowResult>(
      "desktop_capture_window",
      windowTitle,
      script,
      timeout,
    );
  }

  /**
   * Brings target application window to foreground.
   */
  async focusWindow(
    windowTitle: string,
    callTimeoutMs?: number,
  ): Promise<DesktopActionResult<FocusWindowResult>> {
    const timeout = callTimeoutMs ?? this.timeoutMs;

    // 1. Attempt via GangNiaga WebBridge
    const bridgeResult = await this.callWebBridge<FocusWindowResult>(
      "desktop_focus_window",
      { windowTitle },
      timeout,
    );
    if (bridgeResult.attempted && bridgeResult.result) {
      return bridgeResult.result;
    }

    // 2. Fallback to PowerShell Win32 / UIA
    const script = `
${PS_UIA_PREAMBLE}
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Focus {
    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);
}
"@ -ErrorAction SilentlyContinue

$title = ${psStringExpr(windowTitle)}

$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)

$matched = $null
foreach ($w in $wins) {
    try {
        if ($w.Current.Name -match [regex]::Escape($title)) {
            $matched = $w
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}

if (-not $matched) {
    @{ ok = $false; error = "WINDOW_NOT_FOUND: $title" } | ConvertTo-Json -Compress
    exit 0
}

$hwnd = [IntPtr]$matched.Current.NativeWindowHandle
if ([Win32Focus]::IsIconic($hwnd)) {
    [Win32Focus]::ShowWindow($hwnd, 9)
} else {
    [Win32Focus]::ShowWindow($hwnd, 5)
}
$success = [Win32Focus]::SetForegroundWindow($hwnd)

@{
    ok = $true
    action = "desktop_focus_window"
    windowTitle = $matched.Current.Name
    data = @{
        handle = $matched.Current.NativeWindowHandle
        processId = $matched.Current.ProcessId
        focused = $success
    }
} | ConvertTo-Json -Compress
`;

    return this.runPowerShellFallback<FocusWindowResult>(
      "desktop_focus_window",
      windowTitle,
      script,
      timeout,
    );
  }

  /**
   * Observes UIA elements of a target window, reusing the memory runtime's UIA element cache
   * unless forceRefresh is set.
   */
  async observeWindow(
    windowTitle: string,
    options?: {
      filter?: string;
      forceRefresh?: boolean;
      callTimeoutMs?: number;
    },
  ): Promise<DesktopActionResult<ObserveWindowResult>> {
    const start = performance.now();
    const filter = options?.filter?.trim();
    if (!options?.forceRefresh) {
      const cached = filter
        ? (() => {
            const one = this.uiaCache.get(windowTitle, filter);
            return one ? [one] : [];
          })()
        : this.uiaCache.listWindow(windowTitle);
      if (cached.length > 0) {
        this.hookTracker.record({
          hookName: "uia.observe_window",
          phase: "uia",
          durationMs: performance.now() - start,
          ok: true,
          cacheHit: true,
        });
        return {
          ok: true,
          action: "desktop_observe_window",
          windowTitle,
          source: "webbridge",
          data: {
            observed: true,
            cacheHit: true,
            elements: cached.map((item) => ({
              selectorKey: item.selectorKey,
              controlName: item.controlName,
              automationId: item.automationId,
              controlType: item.controlType,
              value: item.value,
              bounds: item.bounds,
            })),
          },
        };
      }
    }

    const timeout = options?.callTimeoutMs ?? this.timeoutMs;
    const cacheElements = (elements: ObserveWindowElement[]) => {
      if (elements.length > 0) {
        this.uiaCache.setWindowSnapshot(
          windowTitle,
          elements.map((el) => ({
            selectorKey:
              el.selectorKey || el.automationId || el.controlName || "unknown",
            controlName: el.controlName,
            automationId: el.automationId,
            controlType: el.controlType,
            value: el.value,
            bounds: el.bounds,
          })),
        );
      }
    };

    const bridgeResult = await this.callWebBridge<ObserveWindowResult>(
      "desktop_observe_window",
      { windowTitle, ...(filter ? { filter } : {}) },
      timeout,
    );
    if (bridgeResult.attempted && bridgeResult.result) {
      const elements = Array.isArray(bridgeResult.result.data?.elements)
        ? bridgeResult.result.data.elements
        : [];
      if (bridgeResult.result.ok) cacheElements(elements);
      this.hookTracker.record({
        hookName: "uia.observe_window",
        phase: "uia",
        durationMs: performance.now() - start,
        ok: bridgeResult.result.ok,
        cacheHit: false,
      });
      return {
        ...bridgeResult.result,
        data: {
          observed: bridgeResult.result.ok,
          cacheHit: false,
          elements,
          handle: bridgeResult.result.data?.handle,
        },
      };
    }

    const script = `
${PS_UIA_PREAMBLE}
$title = ${psStringExpr(windowTitle)}
$flt = ${filter ? psStringExpr(filter) : "$null"}
$root = [System.Windows.Automation.AutomationElement]::RootElement
$wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
$win = $null
foreach ($w in $wins) {
    try {
        if ($w.Current.Name -match [regex]::Escape($title)) {
            $win = $w
            break
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}
if (-not $win) {
    @{ ok = $false; error = "WINDOW_NOT_FOUND: $title" } | ConvertTo-Json -Compress
    exit 0
}
$desc = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
$items = @()
foreach ($el in $desc) {
    if ($items.Count -ge 80) { break }
    try {
        $c = $el.Current
        $selKey = if ($c.AutomationId) { $c.AutomationId } elseif ($c.Name) { $c.Name } else { $c.ClassName }
        if ($flt -and ($selKey -notmatch [regex]::Escape($flt)) -and ($c.Name -notmatch [regex]::Escape($flt))) { continue }
        $val = $null
        $vp = $null
        if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
            $val = $vp.Current.Value
        }
        $rect = $c.BoundingRectangle
        $items += @{
            selectorKey = $selKey
            controlName = $c.Name
            automationId = $c.AutomationId
            controlType = $c.ControlType.ProgrammaticName
            value = $val
            bounds = @{
                x = [int]$rect.X
                y = [int]$rect.Y
                width = [int]$rect.Width
                height = [int]$rect.Height
            }
        }
    } catch {
        # Diagnostic: a single UIA element/window property read may throw; skip it and continue.
    }
}
@{
    ok = $true
    action = "desktop_observe_window"
    windowTitle = $win.Current.Name
    data = @{
        observed = $true
        cacheHit = $false
        handle = $win.Current.NativeWindowHandle
        elements = $items
    }
} | ConvertTo-Json -Depth 5 -Compress
`;
    const psRes = await this.runPowerShellFallback<ObserveWindowResult>(
      "desktop_observe_window",
      windowTitle,
      script,
      timeout,
    );
    const elements = Array.isArray(psRes.data?.elements)
      ? psRes.data.elements
      : [];
    if (psRes.ok) cacheElements(elements);
    this.hookTracker.record({
      hookName: "uia.observe_window",
      phase: "uia",
      durationMs: performance.now() - start,
      ok: psRes.ok,
      cacheHit: false,
    });
    return {
      ...psRes,
      data: {
        observed: psRes.ok,
        cacheHit: false,
        elements,
        handle: psRes.data?.handle,
      },
    };
  }

  /**
   * Verifies post-action window/control state against fresh UIA observation.
   */
  async verifyPostAction(
    windowTitle: string,
    expectation: PostActionExpectation,
    callTimeoutMs?: number,
  ): Promise<DesktopActionResult<PostActionVerificationResult>> {
    this.uiaCache.invalidateWindow(windowTitle);
    const observed = await this.observeWindow(windowTitle, {
      filter: expectation.selector,
      forceRefresh: true,
      callTimeoutMs,
    });
    if (!observed.ok) {
      return {
        ok: false,
        action: "desktop_verify_post_action",
        windowTitle,
        source: observed.source,
        error: observed.error ?? "VERIFY_OBSERVE_FAILED",
        data: {
          verified: false,
          checkedSelector: expectation.selector,
          reason: observed.error ?? "Could not observe window after action.",
        },
      };
    }

    const elements = observed.data?.elements ?? [];
    const selector = expectation.selector?.trim();
    const matched = selector
      ? elements.find(
          (el) =>
            el.selectorKey === selector ||
            el.automationId === selector ||
            el.controlName === selector ||
            el.selectorKey.includes(selector),
        )
      : elements[0];

    const expectedExists = expectation.expectedExists ?? Boolean(selector);
    if (expectedExists && !matched) {
      return {
        ok: false,
        action: "desktop_verify_post_action",
        windowTitle,
        source: observed.source,
        error: `EXPECTED_CONTROL_MISSING: ${selector ?? "any"}`,
        data: {
          verified: false,
          checkedSelector: selector,
          reason: `Control '${selector ?? ""}' was not observed after action.`,
        },
      };
    }
    if (expectation.expectedExists === false && matched) {
      return {
        ok: false,
        action: "desktop_verify_post_action",
        windowTitle,
        source: observed.source,
        error: `CONTROL_STILL_PRESENT: ${selector ?? ""}`,
        data: {
          verified: false,
          checkedSelector: selector,
          observedControlName: matched.controlName,
          reason: `Control '${selector ?? ""}' remained visible when absence was expected.`,
        },
      };
    }
    if (expectation.expectedText !== undefined) {
      const candidateText = matched?.value ?? matched?.controlName ?? "";
      if (!candidateText.includes(expectation.expectedText)) {
        return {
          ok: false,
          action: "desktop_verify_post_action",
          windowTitle,
          source: observed.source,
          error: "EXPECTED_TEXT_MISMATCH",
          data: {
            verified: false,
            checkedSelector: selector,
            observedValue: matched?.value,
            observedControlName: matched?.controlName,
            reason: `Observed text '${candidateText}' did not match '${expectation.expectedText}'.`,
          },
        };
      }
    }
    if (expectation.expectedControlName !== undefined) {
      const actualName = matched?.controlName ?? "";
      if (!actualName.includes(expectation.expectedControlName)) {
        return {
          ok: false,
          action: "desktop_verify_post_action",
          windowTitle,
          source: observed.source,
          error: "EXPECTED_NAME_MISMATCH",
          data: {
            verified: false,
            checkedSelector: selector,
            observedControlName: actualName,
            reason: `Control name '${actualName}' did not match '${expectation.expectedControlName}'.`,
          },
        };
      }
    }

    return {
      ok: true,
      action: "desktop_verify_post_action",
      windowTitle,
      source: observed.source,
      data: {
        verified: true,
        checkedSelector: selector,
        observedValue: matched?.value,
        observedControlName: matched?.controlName,
      },
    };
  }

  /**
   * Executes Observe-Plan-Batch-Verify workflow using existing UIA actions in-place.
   */
  async executeBatch(
    windowTitle: string,
    steps: DesktopBatchStep[],
    options?: DesktopBatchOptions,
  ): Promise<DesktopActionResult<DesktopBatchResult>> {
    return this.hookTracker.measure("uia.execute_batch", "uia", async () => {
      const timeout = options?.callTimeoutMs ?? this.timeoutMs;
      const stopOnError = options?.stopOnError ?? true;

      // 1. Observe
      const initial = await this.observeWindow(windowTitle, {
        forceRefresh: options?.forceObserve,
        callTimeoutMs: timeout,
      });
      if (!initial.ok) {
        return {
          ok: false,
          action: "desktop_execute_batch",
          windowTitle,
          source: initial.source,
          error: initial.error ?? "OBSERVE_FAILED",
          data: {
            phase: "verify",
            totalSteps: steps.length,
            completedSteps: 0,
            observedCount: 0,
            cacheHit: false,
            steps: [],
          },
        };
      }

      // 2. Plan (static step validation before issuing any mutation)
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        if (!step) continue;
        if (
          (step.kind === "click" || step.kind === "type") &&
          !step.selector.trim()
        ) {
          return {
            ok: false,
            action: "desktop_execute_batch",
            windowTitle,
            source: initial.source,
            error: `INVALID_PLAN_STEP_${i}: selector must not be empty`,
            data: {
              phase: "verify",
              totalSteps: steps.length,
              completedSteps: 0,
              observedCount: initial.data?.elements.length ?? 0,
              cacheHit: Boolean(initial.data?.cacheHit),
              steps: [],
            },
          };
        }
      }

      // 3. Batch + 4. Verify
      const outcomes: DesktopBatchStepOutcome[] = [];
      let allOk = true;
      let lastSource = initial.source;

      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        if (!step) continue;
        let stepRes: DesktopActionResult<unknown>;
        if (step.kind === "focus") {
          stepRes = await this.focusWindow(windowTitle, timeout);
        } else if (step.kind === "click") {
          const verifyArg =
            step.verify ?? (options?.verifyAll ? true : undefined);
          stepRes = await this.clickElement(
            windowTitle,
            step.selector,
            step.label,
            timeout,
            verifyArg,
          );
        } else if (step.kind === "type") {
          const verifyArg =
            step.verify ?? (options?.verifyAll ? true : undefined);
          stepRes = await this.typeText(
            windowTitle,
            step.selector,
            step.text,
            timeout,
            verifyArg,
          );
        } else if (step.kind === "read") {
          stepRes = await this.readTable(
            windowTitle,
            step.tableSelector,
            timeout,
          );
        } else {
          const waitMs = Math.max(0, Math.min(step.ms, 10_000));
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          stepRes = {
            ok: true,
            action: "desktop_wait",
            windowTitle,
            source: lastSource,
            data: { waitedMs: waitMs },
          };
        }

        lastSource = stepRes.source;
        const verification = stepRes.details?.verification as
          | PostActionVerificationResult
          | undefined;
        outcomes.push({
          index: i,
          kind: step.kind,
          ok: stepRes.ok,
          ...(verification
            ? { verified: verification.verified, verification }
            : {}),
          ...(stepRes.error ? { error: stepRes.error } : {}),
          ...(stepRes.data !== undefined ? { data: stepRes.data } : {}),
        });
        if (!stepRes.ok) {
          allOk = false;
          if (stopOnError) break;
        }
      }

      return {
        ok: allOk,
        action: "desktop_execute_batch",
        windowTitle,
        source: lastSource,
        ...(allOk
          ? {}
          : {
              error: outcomes.find((o) => !o.ok)?.error ?? "BATCH_STEP_FAILED",
            }),
        data: {
          phase: "verify",
          totalSteps: steps.length,
          completedSteps: outcomes.filter((o) => o.ok).length,
          observedCount: initial.data?.elements.length ?? 0,
          cacheHit: Boolean(initial.data?.cacheHit),
          steps: outcomes,
        },
      };
    });
  }

  /**
   * Communicates with the GangNiaga WebBridge daemon over HTTP.
   */
  private async callWebBridge<T>(
    action: string,
    args: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<{ attempted: boolean; result?: DesktopActionResult<T> }> {
    const fetcher = this.customFetch || globalThis.fetch;
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.min(timeoutMs, 4000),
    );

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (this.apiKey) {
        headers.Authorization = `Bearer ${this.apiKey}`;
        headers["x-gangniaga-token"] = this.apiKey;
      }

      const res = await fetcher(`${this.webBridgeUrl}/command`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action, args }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return { attempted: false };
      }

      const json = (await res.json()) as {
        ok?: boolean;
        success?: boolean;
        data?: T;
        result?: T;
        error?: string;
        details?: Record<string, unknown>;
      };

      const isOk = Boolean(json.ok ?? json.success);
      return {
        attempted: true,
        result: {
          ok: isOk,
          action,
          windowTitle: String(args.windowTitle || ""),
          source: "webbridge",
          data: json.data ?? json.result ?? (json as unknown as T),
          error: json.error,
          details: json.details,
        },
      };
    } catch (err) {
      uiaDiagnostic("webbridge_call_failed", {
        action,
        errorName: err instanceof Error ? err.name : String(err),
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      return { attempted: false };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Executes PowerShell UIAutomation script as deterministic local fallback.
   */
  private async runPowerShellFallback<T>(
    action: string,
    windowTitle: string,
    script: string,
    timeoutMs: number,
  ): Promise<DesktopActionResult<T>> {
    try {
      let stdout = "";
      let stderr = "";
      let exitCode = 0;

      if (this.customPowerShellRunner) {
        const customRes = await this.customPowerShellRunner(script, timeoutMs);
        stdout = customRes.stdout;
        stderr = customRes.stderr;
        exitCode = customRes.exitCode;
      } else {
        const encodedCommand = Buffer.from(script, "utf16le").toString(
          "base64",
        );
        const execResult = await new Promise<{
          stdout: string;
          stderr: string;
          exitCode: number;
        }>((resolve) => {
          let out = "";
          let err = "";
          let outBytes = 0;
          let errBytes = 0;
          let overflowed = false;
          let settled = false;

          const finish = (result: {
            stdout: string;
            stderr: string;
            exitCode: number;
          }) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(result);
          };

          const child = spawn(
            "powershell.exe",
            [
              "-NoProfile",
              "-NonInteractive",
              "-ExecutionPolicy",
              "Bypass",
              "-EncodedCommand",
              encodedCommand,
            ],
            {
              windowsHide: true,
              env: buildSafePowerShellEnv(),
            },
          );

          const timer = setTimeout(() => {
            try {
              child.kill();
            } catch (err) {
              uiaDiagnostic("powershell_process_kill_failed", {
                action,
                stage: "timeout",
                errorName: err instanceof Error ? err.name : String(err),
              });
            }
            finish({
              stdout: out,
              stderr: err ? `${err} (timeout)` : "Execution timed out",
              exitCode: -1,
            });
          }, timeoutMs);

          child.stdout?.on("data", (d: Buffer) => {
            if (overflowed) return;
            const text = d.toString("utf8");
            const bytes = Buffer.byteLength(text, "utf8");
            if (outBytes + bytes > MAX_PS_OUTPUT_BYTES) {
              overflowed = true;
              try {
                child.kill();
              } catch (err) {
                uiaDiagnostic("powershell_process_kill_failed", {
                  action,
                  stage: "stdout_overflow",
                  errorName: err instanceof Error ? err.name : String(err),
                });
              }
              finish({
                stdout: "",
                stderr: `PowerShell stdout exceeded ${MAX_PS_OUTPUT_BYTES} byte limit`,
                exitCode: -1,
              });
              return;
            }
            outBytes += bytes;
            out += text;
          });
          child.stderr?.on("data", (d: Buffer) => {
            if (overflowed) return;
            const text = d.toString("utf8");
            const bytes = Buffer.byteLength(text, "utf8");
            if (errBytes + bytes > MAX_PS_OUTPUT_BYTES) {
              overflowed = true;
              try {
                child.kill();
              } catch (err) {
                uiaDiagnostic("powershell_process_kill_failed", {
                  action,
                  stage: "stderr_overflow",
                  errorName: err instanceof Error ? err.name : String(err),
                });
              }
              finish({
                stdout: "",
                stderr: `PowerShell stderr exceeded ${MAX_PS_OUTPUT_BYTES} byte limit`,
                exitCode: -1,
              });
              return;
            }
            errBytes += bytes;
            err += text;
          });
          child.on("close", (code) => {
            finish({ stdout: out, stderr: err, exitCode: code ?? 0 });
          });
          child.on("error", (e) => {
            finish({ stdout: out, stderr: e.message, exitCode: -1 });
          });
        });

        stdout = execResult.stdout;
        stderr = execResult.stderr;
        exitCode = execResult.exitCode;
      }

      if (stdout.trim()) {
        const trimmed = stdout.trim();
        const candidateLines = [
          trimmed,
          ...trimmed
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter((line) => line.startsWith("{"))
            .reverse(),
        ];
        for (const candidate of candidateLines) {
          try {
            const parsed = JSON.parse(candidate) as {
              ok?: boolean;
              action?: string;
              windowTitle?: string;
              data?: T;
              error?: string;
            };
            return {
              ok: Boolean(parsed.ok),
              action: parsed.action || action,
              windowTitle: parsed.windowTitle || windowTitle,
              source: "powershell",
              data: parsed.data,
              error: parsed.error,
            };
          } catch {
            // Try next candidate line; a single malformed line must not discard valid output.
            uiaDiagnostic("powershell_json_line_parse_skipped", { action });
          }
        }
      }

      return {
        ok: exitCode === 0,
        action,
        windowTitle,
        source: "powershell",
        error:
          stderr.trim() ||
          (exitCode !== 0
            ? `PowerShell exited with code ${exitCode}`
            : undefined),
      };
    } catch (err: unknown) {
      return {
        ok: false,
        action,
        windowTitle,
        source: "powershell",
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

/**
 * Default singleton instance of DesktopUIABridge
 */
export const defaultDesktopBridge = new DesktopUIABridge();

/**
 * Desktop automation primitives conforming to specifications
 */
export async function desktop_click_element(
  windowTitle: string,
  selector: string,
  label?: string,
  options?: DesktopBridgeOptions,
): Promise<DesktopActionResult<ClickElementResult>> {
  const bridge = options ? new DesktopUIABridge(options) : defaultDesktopBridge;
  return bridge.clickElement(windowTitle, selector, label);
}

export async function desktop_type_text(
  windowTitle: string,
  selector: string,
  text: string,
  options?: DesktopBridgeOptions,
): Promise<DesktopActionResult<TypeTextResult>> {
  const bridge = options ? new DesktopUIABridge(options) : defaultDesktopBridge;
  return bridge.typeText(windowTitle, selector, text);
}

export async function desktop_read_table(
  windowTitle: string,
  tableSelector?: string,
  options?: DesktopBridgeOptions,
): Promise<DesktopActionResult<ReadTableResult>> {
  const bridge = options ? new DesktopUIABridge(options) : defaultDesktopBridge;
  return bridge.readTable(windowTitle, tableSelector);
}

export async function desktop_capture_window(
  windowTitle: string,
  options?: DesktopBridgeOptions,
): Promise<DesktopActionResult<CaptureWindowResult>> {
  const bridge = options ? new DesktopUIABridge(options) : defaultDesktopBridge;
  return bridge.captureWindow(windowTitle);
}

export async function desktop_focus_window(
  windowTitle: string,
  options?: DesktopBridgeOptions,
): Promise<DesktopActionResult<FocusWindowResult>> {
  const bridge = options ? new DesktopUIABridge(options) : defaultDesktopBridge;
  return bridge.focusWindow(windowTitle);
}

export async function desktop_observe_window(
  windowTitle: string,
  filter?: string,
  options?: DesktopBridgeOptions & { forceRefresh?: boolean },
): Promise<DesktopActionResult<ObserveWindowResult>> {
  const bridge = options ? new DesktopUIABridge(options) : defaultDesktopBridge;
  return bridge.observeWindow(windowTitle, {
    filter,
    forceRefresh: options?.forceRefresh,
  });
}

export async function desktop_execute_batch(
  windowTitle: string,
  steps: DesktopBatchStep[],
  options?: DesktopBridgeOptions & DesktopBatchOptions,
): Promise<DesktopActionResult<DesktopBatchResult>> {
  const bridge = options ? new DesktopUIABridge(options) : defaultDesktopBridge;
  return bridge.executeBatch(windowTitle, steps, options);
}
