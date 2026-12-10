# Edge WebView2, Chrome DevTools MCP & REA Agent Debugging Runbook

> **Scope:** Operational guide for coding agents (Antigravity, Claude Code, Cursor, Codex) inspecting GangNiaga Web (`gangniaga.my`), GangNiaga Desktop (Tauri v2 / Windows WebView2), and MV3 Extension packages.
> **References:**
> - Microsoft Edge DevTools MCP for sites and WebView2: https://learn.microsoft.com/en-us/microsoft-edge/web-ai/devtools-mcp-server
> - Microsoft Edge WebMCP: https://learn.microsoft.com/en-us/microsoft-edge/web-ai/webmcp
> - Microsoft Edge Sidebar PWA: https://learn.microsoft.com/en-us/microsoft-edge/web-platform/sidebar

---

## 1. Local Debugging of GangNiaga Desktop (Tauri v2 / Windows WebView2)

`GangNiagaBot/desktop/` runs on **Tauri v2**, which embeds **Microsoft Edge WebView2** on Windows (`desktop/src-tauri/tauri.conf.json`).

### Dev-Only Attachment (`chrome-devtools-mcp`)
1. Launch a **local development** desktop session with WebView2 remote debugging enabled on loopback **only**:
   ```powershell
   $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9222"
   bun --cwd d:\ChatGPT\GangNiaga\GangNiagaBot\desktop run tauri dev
   ```
2. Verify CDP discovery on loopback (`http://127.0.0.1:9222/json/list`) — never expose port `9222` on non-loopback interfaces or in signed production installers.
3. Attach via `chrome-devtools-mcp` (or REA MCP `list_browser_targets` / `inspect_web_page` / `discover_webmcp_tools` with `cdp_endpoint: "http://127.0.0.1:9222"`).

---

## 2. Observed Tauri Desktop Branding Checklist (Owner-Gated Before Release)

Observed in `GangNiagaBot/desktop/src-tauri/tauri.conf.json` (2026-12-10):
- Line 3: `"productName": "OpenBot"`
- Line 5: `"identifier": "ai.copilotkit.openbot.desktop"`
- Line 15: `"title": "OpenBot"`
- Line 72: `"publisher": "CopilotKit"`
- Line 73: `"copyright": "OpenBot by CopilotKit"`
- Line 81: `"schemes": ["openbot"]`

**Guardrail:** Do NOT change `identifier` or deep-link `schemes` without explicit Owner approval and coordinated updater/signing key rotation.

---

## 3. REA MCP Verification & Offline `AgentEnv` (RM0 Regression Sandbox)

Reserve `reverse-engineer-anything` (`rea` MCP) strictly for runtime inspection, packaged artifacts, and offline `AgentEnv` bundles — never for reading ordinary TypeScript source files.

1. **WebMCP Runtime Surface Audit (requires active CDP target):**
   - `rea:list_browser_targets` → pick target ID on `https://gangniaga.my`.
   - `rea:discover_webmcp_tools(cdp_endpoint, target_id)` → verify unauthenticated `/welcome` exposes ONLY root tools (`get_workspace_status`, `open_workspace_page`, `set_display_preferences`) and zero authed tools.
2. **Offline `AgentEnv` Capture (RM0 Agent Replay):**
   - `rea:capture_browser_scenario` against public `https://gangniaga.my/welcome` → `rea:export_environment_bundle` into an ignored scratch directory (never commit captures or authenticated cookies!).
3. **Desktop & Extension Release Verification (Pre-Release Supply-Chain Gate):**
   - Signed Windows installers (`.exe` / `.msi`): `rea:inspect_pe_certificates`, `rea:inspect_pe_load_config`, `rea:inspect_rust_binary`.
   - Chrome / Microsoft Edge Add-ons ZIP (`extension/dist` / packaged store ZIP): `rea:open_binary` / `rea:analyze_javascript_application` to verify zero leaked private keys (`key.pem` excluded from Edge ZIP, verified by `extension/scripts/store-package.test.ts`) and zero unintended sourcemaps.
