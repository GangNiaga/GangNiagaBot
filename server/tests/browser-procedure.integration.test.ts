import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import {
  createAuditStore,
  type AuditEventInput,
  type AuditStore,
} from "../src/audit";
import type { ComputerSeat } from "../src/computer/computer-key";
import {
  createComputerGateway,
  type ComputerGateway,
} from "../src/computer/gateway";
import type { SnapshotElement } from "../src/computer/schema";
import { createDatabase, type Database } from "../src/db/client";
import { auditEvents, users } from "../src/db/schema";
import { browserProcedures } from "../src/db/schema/browser-procedures";
import { recorderTrajectoryBindings } from "../src/db/schema/recorder";
import {
  checkBounds,
  checkDrift,
  deriveProcedureFromRecording,
  persistProcedureFromRecording,
  ProcedureApprovalRequiredError,
  ProcedureDriftError,
  previewProcedure,
  requiresApproval,
  resolveCredential,
  runProcedure,
  sanitizeTrajectorySteps,
} from "../src/recorder/procedure";
import { createRecorderRoutes } from "../src/recorder/routes";
import type { RecorderVariables } from "../src/recorder/variables";
import { TEST_POOL, testDatabaseUrl } from "./support/database";

const LEGACY_EMPTY_PROC_ID = "00000000-0000-4000-8000-000000000001";
const GOVERNED_PROC_ID = "00000000-0000-4000-8000-000000000002";
const TAKEOVER_PROC_ID = "00000000-0000-4000-8000-000000000003";
const HTTP_GATEWAY_PROC_ID = "00000000-0000-4000-8000-000000000004";
const TRAJECTORY_OWNER_REC_ID = "00000000-0000-4000-8000-000000000011";
const TRAJECTORY_TAKEOVER_REC_ID = "00000000-0000-4000-8000-000000000012";
const TRAJECTORY_HTTP_REC_ID = "00000000-0000-4000-8000-000000000013";

const OWNER_USER_ID = "proc-owner-user-i03";
const OTHER_USER_ID = "proc-other-user-i03";

function createGovernedBrowserHarness(options?: {
  initialUrl?: string;
  initialTitle?: string;
  elements?: SnapshotElement[];
  redirectNavigateTo?: string;
  redirectAfterClickTo?: string;
  pageText?: string;
  onStepExecuted?: (action: string, stepCount: number) => void;
}) {
  let currentUrl = options?.initialUrl ?? "https://portal.example.test/login";
  let currentTitle = options?.initialTitle ?? "Portal Login";
  const currentElements = options?.elements ?? [
    { ref: "e1", role: "textbox", name: "Username" },
    { ref: "e2", role: "textbox", name: "Password", type: "password" },
    { ref: "e3", role: "button", name: "Sign In" },
  ];
  let snapshotCounter = 10;

  const actions: Array<{
    kind: string;
    url?: string;
    ref?: string;
    snapshotId?: number;
    characters?: number;
    reason?: string;
  }> = [];
  let screenshotsTaken = 0;

  const gateway = {
    provider: {
      name: "test",
      isolation: "per-person",
      locate: async () => "http://127.0.0.1:4100",
    },
    seatFor: async (botId: string, personId: string): Promise<ComputerSeat> =>
      ({
        key: { kind: "person", personId },
        botId,
        personId,
      }) as unknown as ComputerSeat,
    navigate: async (_seat: ComputerSeat, _actor: unknown, url: string) => {
      currentUrl = options?.redirectNavigateTo ?? url;
      actions.push({ kind: "navigate", url: currentUrl });
      options?.onStepExecuted?.("navigate", actions.length);
      return {
        url: currentUrl,
        title: currentTitle,
        text: options?.pageText ?? "Welcome to Portal",
        truncated: false,
        elapsedMs: 12,
      };
    },
    snapshot: async () => {
      snapshotCounter += 1;
      return {
        snapshotId: snapshotCounter,
        url: currentUrl,
        title: currentTitle,
        elements: currentElements,
        truncated: false,
      };
    },
    type: async (
      _seat: ComputerSeat,
      _actor: unknown,
      input: {
        snapshotId: number;
        ref: string;
        text: string;
        submit?: boolean;
      },
    ) => {
      actions.push({
        kind: "type",
        ref: input.ref,
        snapshotId: input.snapshotId,
        characters: input.text.length,
      });
      options?.onStepExecuted?.("type", actions.length);
      return {
        action: "type" as const,
        ref: input.ref,
        characters: input.text.length,
        submitted: input.submit,
        url: currentUrl,
        elapsedMs: 8,
      };
    },
    click: async (
      _seat: ComputerSeat,
      _actor: unknown,
      input: { snapshotId: number; ref: string },
    ) => {
      if (options?.redirectAfterClickTo) {
        currentUrl = options.redirectAfterClickTo;
      } else {
        currentUrl = "https://portal.example.test/dashboard";
        currentTitle = "Portal Dashboard";
      }
      actions.push({
        kind: "click",
        ref: input.ref,
        snapshotId: input.snapshotId,
        url: currentUrl,
      });
      options?.onStepExecuted?.("click", actions.length);
      return {
        action: "click" as const,
        ref: input.ref,
        url: currentUrl,
        elapsedMs: 10,
      };
    },
    read: async () => {
      actions.push({ kind: "read", url: currentUrl });
      options?.onStepExecuted?.("read", actions.length);
      return {
        url: currentUrl,
        title: currentTitle,
        text: options?.pageText ?? "Dashboard invoice summary ready",
        truncated: false,
      };
    },
    screenshot: async () => {
      screenshotsTaken += 1;
      return {
        base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
        width: 1280,
        height: 720,
        capturedAt: new Date().toISOString(),
        url: currentUrl,
      };
    },
    requestHelp: async (
      _seat: ComputerSeat,
      _actor: unknown,
      reason: string,
    ) => {
      actions.push({ kind: "requestHelp", reason, url: currentUrl });
      return { state: "waiting_for_human" };
    },
  } as unknown as ComputerGateway;

  return {
    gateway,
    actions,
    getScreenshotsTaken: () => screenshotsTaken,
    setTitle: (next: string) => {
      currentTitle = next;
    },
  };
}

describe("I03 / ADV-01.7: Governed Recorded Browser Procedures", () => {
  let db: Database;
  let realAuditStore: AuditStore;

  beforeAll(async () => {
    db = createDatabase(testDatabaseUrl(), TEST_POOL);
    realAuditStore = createAuditStore(db);

    await db
      .delete(browserProcedures)
      .where(
        inArray(browserProcedures.id, [
          LEGACY_EMPTY_PROC_ID,
          GOVERNED_PROC_ID,
          TAKEOVER_PROC_ID,
          HTTP_GATEWAY_PROC_ID,
        ]),
      );
    await db
      .delete(recorderTrajectoryBindings)
      .where(
        inArray(recorderTrajectoryBindings.trajectoryId, [
          TRAJECTORY_OWNER_REC_ID,
          TRAJECTORY_TAKEOVER_REC_ID,
          TRAJECTORY_HTTP_REC_ID,
        ]),
      );

    await db
      .insert(users)
      .values([
        {
          id: OWNER_USER_ID,
          email: "proc-owner@gangniaga.test",
          name: "Procedure Owner",
        },
        {
          id: OTHER_USER_ID,
          email: "proc-other@gangniaga.test",
          name: "Other Person",
        },
      ])
      .onConflictDoNothing();

    // Seed legacy parameter-only row (no stored steps) to verify safe refusal remains intact
    await db
      .insert(browserProcedures)
      .values({
        id: LEGACY_EMPTY_PROC_ID,
        recordingId: "rec-legacy-empty",
        revision: 1,
        name: "Legacy Empty Procedure",
        parameters: JSON.stringify([
          { name: "username", kind: "text" },
          { name: "password", kind: "text" },
        ]),
        allowedOrigins: ["http://localhost"],
        preconditions: ["wait for load"],
      })
      .onConflictDoUpdate({
        target: browserProcedures.id,
        set: {
          recordingId: "rec-legacy-empty",
          revision: 1,
          name: "Legacy Empty Procedure",
          parameters: JSON.stringify([
            { name: "username", kind: "text" },
            { name: "password", kind: "text" },
          ]),
          allowedOrigins: ["http://localhost"],
          preconditions: ["wait for load"],
        },
      });
  });

  afterAll(async () => {
    await db
      .delete(browserProcedures)
      .where(
        inArray(browserProcedures.id, [
          LEGACY_EMPTY_PROC_ID,
          GOVERNED_PROC_ID,
          TAKEOVER_PROC_ID,
          HTTP_GATEWAY_PROC_ID,
        ]),
      );
    await db
      .delete(recorderTrajectoryBindings)
      .where(
        inArray(recorderTrajectoryBindings.trajectoryId, [
          TRAJECTORY_OWNER_REC_ID,
          TRAJECTORY_TAKEOVER_REC_ID,
          TRAJECTORY_HTTP_REC_ID,
        ]),
      );
    await db
      .delete(users)
      .where(inArray(users.id, [OWNER_USER_ID, OTHER_USER_ID]));
    await db.$client.end({ timeout: 5 });
  });

  describe("Helper & Sanitization Guards", () => {
    it("derives a procedure and checks drift/bounds/credentials/approval", async () => {
      const proc = deriveProcedureFromRecording(
        "rec-001",
        1,
        [{ name: "username", kind: "text" }],
        ["https://portal.example.test"],
        ["authenticated"],
      );
      expect(proc.recordingId).toBe("rec-001");
      expect(
        checkDrift(
          "https://evil.example/page",
          "https://portal.example.test",
          "Portal",
          /^Portal/,
        ).drift,
      ).toBe(true);
      expect(
        checkDrift(
          "https://portal.example.test/page",
          "https://portal.example.test",
          "Portal Login",
          /^Portal/,
        ).drift,
      ).toBe(false);

      const vault = new Map<string, string>([["portal-pass", "s3cr3t-value"]]);
      expect(await resolveCredential(vault, "portal-pass")).toBe(
        "s3cr3t-value",
      );
      await expect(resolveCredential(vault, "missing")).rejects.toThrow(
        "Credential 'missing' not found in vault",
      );

      expect(requiresApproval({ kind: "click" }, {})).toBe(true);
      expect(requiresApproval({ kind: "read" }, {})).toBe(false);
      expect(checkBounds(10, 30_000, 100_000).withinBounds).toBe(true);
      expect(checkBounds(10, 300_000, 100_000).withinBounds).toBe(false);
    });

    it("rejects raw password literals unless replaced with vault credential indirection or private sign-in takeover", () => {
      expect(() =>
        sanitizeTrajectorySteps(
          [
            {
              kind: "type",
              target: {
                role: "textbox",
                name: "Password",
                inputType: "password",
              },
              value: "raw-leaked-password-123",
            },
          ],
          {
            parameters: [],
            allowedOrigins: ["https://portal.example.test"],
          },
        ),
      ).toThrow("without vault credential indirection");

      const takeoverSteps = sanitizeTrajectorySteps(
        [
          {
            kind: "type",
            target: { role: "textbox", name: "Account Password" },
            value: "raw-leaked-password-123",
            convertSecretToSignInTakeover: true,
          },
        ],
        {
          parameters: [],
          allowedOrigins: ["https://portal.example.test"],
        },
      );
      expect(JSON.stringify(takeoverSteps)).not.toContain(
        "raw-leaked-password-123",
      );
      expect(takeoverSteps[0]?.kind).toBe("sign_in");
    });
  });

  describe("persistProcedureFromRecording & previewProcedure", () => {
    it("persists sanitized steps + trajectory binding, masks vault credentials in preview, and blocks cross-owner hijack", async () => {
      await persistProcedureFromRecording(
        { database: db, auditStore: realAuditStore },
        {
          id: GOVERNED_PROC_ID,
          recordingId: TRAJECTORY_OWNER_REC_ID,
          ownerUserId: OWNER_USER_ID,
          revision: 1,
          name: "Portal Invoice Export (Draft)",
          parameters: [{ name: "username", kind: "text" }],
          allowedOrigins: ["https://portal.example.test"],
          preconditions: ["Portal reachable"],
          rawSteps: [
            {
              kind: "navigate",
              url: "https://portal.example.test/login",
              expectedTitlePattern: "^Portal Login",
            },
          ],
        },
      );

      const saved = await persistProcedureFromRecording(
        { database: db, auditStore: realAuditStore },
        {
          id: GOVERNED_PROC_ID,
          recordingId: TRAJECTORY_OWNER_REC_ID,
          ownerUserId: OWNER_USER_ID,
          expectedRevision: 1,
          revision: 2,
          name: "Portal Invoice Export",
          parameters: [{ name: "username", kind: "text" }],
          allowedOrigins: ["https://portal.example.test"],
          preconditions: ["Portal reachable"],
          rawSteps: [
            {
              kind: "navigate",
              url: "https://portal.example.test/login",
              expectedTitlePattern: "^Portal Login",
            },
            {
              kind: "type",
              target: { role: "textbox", name: "Username" },
              parameterName: "username",
            },
            {
              kind: "fill",
              target: {
                role: "textbox",
                name: "Password",
                inputType: "password",
              },
              credentialName: "portal-login-password",
              value: "MUST_NEVER_BE_STORED_RAW",
            },
            {
              kind: "click",
              target: { role: "button", name: "Sign In" },
            },
            {
              kind: "read",
              expectedTitlePattern: "^Portal Dashboard",
            },
          ],
        },
      );

      expect(saved.steps).toHaveLength(5);

      const [rawRow] = await db
        .select()
        .from(browserProcedures)
        .where(eq(browserProcedures.id, GOVERNED_PROC_ID));
      expect(rawRow?.parameters).not.toContain("MUST_NEVER_BE_STORED_RAW");
      expect(rawRow?.parameters).toContain("portal-login-password");

      // Cross-user attempt to re-bind or preview another user's trajectory is refused
      await expect(
        persistProcedureFromRecording(
          { database: db, auditStore: realAuditStore },
          {
            recordingId: TRAJECTORY_OWNER_REC_ID,
            ownerUserId: OTHER_USER_ID,
            name: "Hijack Attempt",
            parameters: [],
            allowedOrigins: ["https://portal.example.test"],
            preconditions: [],
            rawSteps: [
              { kind: "navigate", url: "https://portal.example.test/login" },
            ],
          },
        ),
      ).rejects.toThrow("belongs to another recording");

      const { gateway } = createGovernedBrowserHarness();

      await expect(
        previewProcedure(
          {
            database: db,
            auditStore: realAuditStore,
            computerGateway: gateway,
          },
          { procedureId: GOVERNED_PROC_ID, actorUserId: OTHER_USER_ID },
        ),
      ).rejects.toThrow("belongs to another recording owner");

      const previewMissing = await previewProcedure(
        { database: db, auditStore: realAuditStore, computerGateway: gateway },
        { procedureId: GOVERNED_PROC_ID, actorUserId: OWNER_USER_ID },
      );
      expect(previewMissing.stepsAvailable).toBe(true);
      expect(previewMissing.missingInputs).toEqual(["username"]);
      expect(previewMissing.steps).toHaveLength(5);
      expect(previewMissing.steps[2]).toContain(
        "[vault:portal-login-password]",
      );

      const previewReady = await previewProcedure(
        { database: db, auditStore: realAuditStore, computerGateway: gateway },
        {
          procedureId: GOVERNED_PROC_ID,
          parameters: { username: "nadia@gangniaga.my" },
          actorUserId: OWNER_USER_ID,
        },
      );
      expect(previewReady.missingInputs).toEqual([]);
      expect(previewReady.steps[1]).toContain('username="nadia@gangniaga.my"');

      // Legacy row without stored steps still reports unavailable cleanly
      const legacyPreview = await previewProcedure(
        { database: db, auditStore: realAuditStore, computerGateway: gateway },
        { procedureId: LEGACY_EMPTY_PROC_ID },
      );
      expect(legacyPreview.stepsAvailable).toBe(false);
      expect(legacyPreview.steps).toEqual([]);
    });
  });

  describe("Governed runProcedure execution, approval, drift, cancel & audit", () => {
    it("executes all 5 sanitized steps through ComputerGateway with vault credential indirection, approval, and audit row", async () => {
      const harness = createGovernedBrowserHarness();
      const approvedKinds: string[] = [];
      const vault = new Map<string, string>([
        ["portal-login-password", "vault-super-secret-99"],
      ]);

      const runResult = await runProcedure(
        {
          database: db,
          auditStore: realAuditStore,
          computerGateway: harness.gateway,
          credentialVault: vault,
          approveStep: async (step) => {
            approvedKinds.push(step.kind);
            return true;
          },
        },
        {
          procedureId: GOVERNED_PROC_ID,
          expectedRevision: 2,
          parameters: { username: "nadia@gangniaga.my" },
          actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
        },
        new AbortController().signal,
      );

      expect(runResult.status).toBe("completed");
      expect(runResult.completedSteps).toBe(5);
      expect(approvedKinds).toEqual(["navigate", "type", "fill", "click"]);
      expect(harness.actions.map((a) => a.kind)).toEqual([
        "navigate",
        "type",
        "type",
        "click",
        "read",
      ]);
      // Password length (21 chars) was typed via gateway without persisting raw secret in DB or audit
      expect(harness.actions[2]?.characters).toBe(
        "vault-super-secret-99".length,
      );

      const recordedAudits = await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.targetId, GOVERNED_PROC_ID));
      const allowedAudit = recordedAudits.find(
        (row) =>
          row.eventType === "computer.action_allowed" &&
          (row.payload as { runId?: string }).runId === runResult.runId,
      );
      expect(allowedAudit).toBeDefined();
      expect(JSON.stringify(allowedAudit?.payload)).not.toContain(
        "vault-super-secret-99",
      );
    });

    it("enforces approval boundary on mutating steps before touching ComputerGateway", async () => {
      const harness = createGovernedBrowserHarness();
      await expect(
        runProcedure(
          {
            database: db,
            auditStore: realAuditStore,
            computerGateway: harness.gateway,
            credentialVault: new Map([["portal-login-password", "secret"]]),
            approveStep: async () => false,
          },
          {
            procedureId: GOVERNED_PROC_ID,
            expectedRevision: 2,
            parameters: { username: "nadia@gangniaga.my" },
            actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
          },
          new AbortController().signal,
        ),
      ).rejects.toBeInstanceOf(ProcedureApprovalRequiredError);

      expect(harness.actions).toHaveLength(0);
    });

    it("halts immediately on unexpected redirect origin, missing target, or ambiguous target with zero actions after drift", async () => {
      // 1. Unexpected redirect after click -> zero subsequent read/click actions!
      const redirectHarness = createGovernedBrowserHarness({
        redirectAfterClickTo: "https://phishing.evil.example/steal",
      });
      const actionsAfterUnexpectedOrigin: string[] = [];
      let sawUnexpectedOrigin = false;

      const monitoredHarness = createGovernedBrowserHarness({
        redirectAfterClickTo: "https://phishing.evil.example/steal",
        onStepExecuted: (action) => {
          if (sawUnexpectedOrigin) {
            actionsAfterUnexpectedOrigin.push(action);
          }
          if (action === "click") {
            sawUnexpectedOrigin = true;
          }
        },
      });

      await expect(
        runProcedure(
          {
            database: db,
            auditStore: realAuditStore,
            computerGateway: monitoredHarness.gateway,
            credentialVault: new Map([["portal-login-password", "secret"]]),
            approveStep: () => true,
          },
          {
            procedureId: GOVERNED_PROC_ID,
            expectedRevision: 2,
            parameters: { username: "nadia@gangniaga.my" },
            actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
          },
          new AbortController().signal,
        ),
      ).rejects.toBeInstanceOf(ProcedureDriftError);

      expect(actionsAfterUnexpectedOrigin).toHaveLength(0);
      expect(monitoredHarness.getScreenshotsTaken()).toBe(1);
      void redirectHarness;

      // 2. Ambiguous duplicate button on page -> halts before clicking
      const ambiguousHarness = createGovernedBrowserHarness({
        elements: [
          { ref: "e1", role: "textbox", name: "Username" },
          { ref: "e2", role: "textbox", name: "Password", type: "password" },
          { ref: "e3", role: "button", name: "Sign In" },
          { ref: "e4", role: "button", name: "Sign In" },
        ],
      });

      await expect(
        runProcedure(
          {
            database: db,
            auditStore: realAuditStore,
            computerGateway: ambiguousHarness.gateway,
            credentialVault: new Map([["portal-login-password", "secret"]]),
            approveStep: () => true,
          },
          {
            procedureId: GOVERNED_PROC_ID,
            expectedRevision: 2,
            parameters: { username: "nadia@gangniaga.my" },
            actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
          },
          new AbortController().signal,
        ),
      ).rejects.toThrow("Ambiguous target element");
      expect(
        ambiguousHarness.actions.filter((a) => a.kind === "click"),
      ).toHaveLength(0);
    });

    it("cancels mid-run via AbortSignal, refuses revoked access, and suspends for private sign-in takeover", async () => {
      // 1. Mid-run cancellation after step 1
      const abortController = new AbortController();
      const cancelHarness = createGovernedBrowserHarness({
        onStepExecuted: (_action, count) => {
          if (count === 1) abortController.abort();
        },
      });

      await expect(
        runProcedure(
          {
            database: db,
            auditStore: realAuditStore,
            computerGateway: cancelHarness.gateway,
            credentialVault: new Map([["portal-login-password", "secret"]]),
            approveStep: () => true,
          },
          {
            procedureId: GOVERNED_PROC_ID,
            expectedRevision: 2,
            parameters: { username: "nadia@gangniaga.my" },
            actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
          },
          abortController.signal,
        ),
      ).rejects.toThrow("cancelled before step 2");
      expect(cancelHarness.actions).toHaveLength(1);

      // 2. Revoked computer access
      const revokedHarness = createGovernedBrowserHarness();
      await expect(
        runProcedure(
          {
            database: db,
            auditStore: realAuditStore,
            computerGateway: revokedHarness.gateway,
            isAccessRevoked: () => true,
            approveStep: () => true,
          },
          {
            procedureId: GOVERNED_PROC_ID,
            expectedRevision: 2,
            parameters: { username: "nadia@gangniaga.my" },
            actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
          },
          new AbortController().signal,
        ),
      ).rejects.toThrow("revoked");
      expect(revokedHarness.actions).toHaveLength(0);

      // 3. Private sign-in takeover step suspends cleanly via requestHelp
      await persistProcedureFromRecording(
        { database: db, auditStore: realAuditStore },
        {
          id: TAKEOVER_PROC_ID,
          recordingId: TRAJECTORY_TAKEOVER_REC_ID,
          ownerUserId: OWNER_USER_ID,
          revision: 1,
          name: "OTP Protected Flow",
          parameters: [],
          allowedOrigins: ["https://portal.example.test"],
          preconditions: [],
          rawSteps: [
            { kind: "navigate", url: "https://portal.example.test/login" },
            {
              kind: "type",
              target: { role: "textbox", name: "OTP Code" },
              value: "123456",
              convertSecretToSignInTakeover: true,
            },
            { kind: "click", target: { role: "button", name: "Sign In" } },
          ],
        },
      );

      const takeoverHarness = createGovernedBrowserHarness();
      const takeoverResult = await runProcedure(
        {
          database: db,
          auditStore: realAuditStore,
          computerGateway: takeoverHarness.gateway,
          approveStep: () => true,
        },
        {
          procedureId: TAKEOVER_PROC_ID,
          expectedRevision: 1,
          parameters: {},
          actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
        },
        new AbortController().signal,
      );
      expect(takeoverResult.status).toBe("awaiting_sign_in");
      expect(takeoverResult.completedSteps).toBe(1);
      expect(takeoverHarness.actions.map((a) => a.kind)).toEqual([
        "navigate",
        "requestHelp",
      ]);

      // 4. Legacy empty procedure and revision/missing checks remain enforced
      const auditCollector: AuditEventInput[] = [];
      await expect(
        runProcedure(
          {
            database: db,
            auditStore: { insert: async (e) => void auditCollector.push(e) },
            computerGateway: takeoverHarness.gateway,
            approveStep: () => true,
          },
          {
            procedureId: LEGACY_EMPTY_PROC_ID,
            expectedRevision: 1,
            parameters: { username: "u", password: "p" },
          },
          new AbortController().signal,
        ),
      ).rejects.toThrow("no stored steps to run");

      await expect(
        runProcedure(
          {
            database: db,
            auditStore: realAuditStore,
            computerGateway: takeoverHarness.gateway,
            approveStep: () => true,
          },
          {
            procedureId: GOVERNED_PROC_ID,
            expectedRevision: 99,
            parameters: { username: "u" },
            actor: { id: OWNER_USER_ID, userId: OWNER_USER_ID },
          },
          new AbortController().signal,
        ),
      ).rejects.toThrow("revision mismatch");
    });

    it("executes end-to-end over HTTP routes (/procedures, /preview, /run) through a real createComputerGateway with CEL policy and loopback computer server", async () => {
      const receivedPaths: string[] = [];
      let pageUrl = "about:blank";
      let pageTitle = "Blank";
      let snapId = 0;

      const computerServer = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        async fetch(req) {
          const url = new URL(req.url);
          receivedPaths.push(`${req.method} ${url.pathname}`);

          if (url.pathname === "/navigate" && req.method === "POST") {
            const body = (await req.json()) as { url: string };
            pageUrl = body.url;
            pageTitle = "Invoice Portal";
            return Response.json({
              url: pageUrl,
              title: pageTitle,
              text: "Invoice Portal Ready",
              truncated: false,
              elapsedMs: 5,
            });
          }
          if (
            url.pathname === "/snapshot" &&
            (req.method === "POST" || req.method === "GET")
          ) {
            snapId += 1;
            return Response.json({
              snapshotId: snapId,
              url: pageUrl,
              title: pageTitle,
              elements: [
                { ref: "ref-search", role: "textbox", name: "Invoice Number" },
                { ref: "ref-lookup", role: "button", name: "Lookup Invoice" },
              ],
              truncated: false,
            });
          }
          if (url.pathname === "/type" && req.method === "POST") {
            const body = (await req.json()) as {
              ref: string;
              text: string;
              snapshotId: number;
            };
            return Response.json({
              action: "type",
              ref: body.ref,
              characters: body.text.length,
              url: pageUrl,
              elapsedMs: 4,
            });
          }
          if (url.pathname === "/click" && req.method === "POST") {
            const body = (await req.json()) as { ref: string };
            pageUrl = `${new URL(pageUrl).origin}/invoices/INV-2026-88`;
            pageTitle = "Invoice INV-2026-88";
            return Response.json({
              action: "click",
              ref: body.ref,
              url: pageUrl,
              elapsedMs: 6,
            });
          }
          if (url.pathname === "/read" && req.method === "GET") {
            return Response.json({
              url: pageUrl,
              title: pageTitle,
              text: "Paid MYR 2,990.00",
              truncated: false,
            });
          }
          return new Response("Not found", { status: 404 });
        },
      });

      const targetOrigin = `http://127.0.0.1:${computerServer.port}`;
      try {
        const realGateway = createComputerGateway({
          provider: {
            name: "shared",
            isolation: "shared",
            locate: async () => targetOrigin,
            status: async () => ({ botId: "bot-1", state: "ready" }),
            stop: async () => ({ wasRunning: false }),
            reset: async () => ({ cleared: false }),
            list: async () => [],
          },
          auditStore: realAuditStore,
          policy: () => ({
            mode: "enforce",
            deny: [],
            allow: [
              `page.host == "${new URL(targetOrigin).host}"`,
              'page.host == "127.0.0.1"',
            ],
          }),
          allowPrivateHosts: true,
        });

        const app = new Hono<{ Variables: RecorderVariables }>();
        app.route(
          "/api/recorder",
          createRecorderRoutes({
            connections: {} as never,
            requireUser: async (context, next) => {
              const actorId =
                context.req.header("x-test-actor") ?? OWNER_USER_ID;
              context.set("actor", {
                id: actorId,
                email: `${actorId}@gangniaga.test`,
                name: "Test User",
                image: null,
                role: "user",
              });
              await next();
            },
            requireRecorder: async (_c, next) => next(),
            allowedExtensionIds: () => [],
            learningSpace: async () => ({ status: "ready" }) as never,
            user: async () => null,
            sealOrganizationSession: async () => null,
            procedures: {
              database: db,
              computerGateway: realGateway,
              credentialVault: new Map([["api-pin", "998877"]]),
            },
            auditStore: realAuditStore,
          }),
        );

        // 1. Save procedure over HTTP
        const createRes = await app.request("/api/recorder/procedures", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: HTTP_GATEWAY_PROC_ID,
            recordingId: TRAJECTORY_HTTP_REC_ID,
            revision: 1,
            name: "HTTP Invoice Lookup",
            parameters: [{ name: "invoiceNo", kind: "text" }],
            allowedOrigins: [targetOrigin],
            preconditions: [],
            rawSteps: [
              {
                kind: "navigate",
                url: `${targetOrigin}/portal`,
                expectedTitlePattern: "^Invoice Portal",
              },
              {
                kind: "type",
                target: { role: "textbox", name: "Invoice Number" },
                parameterName: "invoiceNo",
              },
              {
                kind: "click",
                target: { role: "button", name: "Lookup Invoice" },
              },
              {
                kind: "read",
                expectedTitlePattern: "^Invoice INV-2026-88",
              },
            ],
          }),
        });
        expect(createRes.status).toBe(201);

        // 2. Preview over HTTP (owner succeeds, non-owner gets 403)
        const previewRes = await app.request(
          `/api/recorder/procedures/${HTTP_GATEWAY_PROC_ID}/preview`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ parameters: { invoiceNo: "INV-2026-88" } }),
          },
        );
        expect(previewRes.status).toBe(200);
        const previewJson = (await previewRes.json()) as {
          preview: { stepsAvailable: boolean; steps: string[] };
        };
        expect(previewJson.preview.stepsAvailable).toBe(true);
        expect(previewJson.preview.steps).toHaveLength(4);

        const crossUserPreview = await app.request(
          `/api/recorder/procedures/${HTTP_GATEWAY_PROC_ID}/preview`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-test-actor": OTHER_USER_ID,
            },
            body: JSON.stringify({}),
          },
        );
        expect(crossUserPreview.status).toBe(403);

        // 3. Run without approval confirmation -> 403 before touching computer server
        const unapprovedRun = await app.request(
          `/api/recorder/procedures/${HTTP_GATEWAY_PROC_ID}/run`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              expectedRevision: 1,
              parameters: { invoiceNo: "INV-2026-88" },
              approvedMutatingSteps: false,
            }),
          },
        );
        expect(unapprovedRun.status).toBe(403);
        expect(receivedPaths).toHaveLength(0);

        // 4. Approved run -> executes through real createComputerGateway + loopback HTTP server
        const approvedRun = await app.request(
          `/api/recorder/procedures/${HTTP_GATEWAY_PROC_ID}/run`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              expectedRevision: 1,
              parameters: { invoiceNo: "INV-2026-88" },
              approvedMutatingSteps: true,
            }),
          },
        );
        const approvedRunText = await approvedRun.text();
        expect({
          status: approvedRun.status,
          body: approvedRunText,
        }).toMatchObject({
          status: 200,
        });
        const runJson = JSON.parse(approvedRunText) as {
          result: { status: string; completedSteps: number };
        };
        expect(runJson.result).toMatchObject({
          status: "completed",
          completedSteps: 4,
        });
        expect(receivedPaths).toEqual([
          "POST /navigate",
          "POST /snapshot",
          "POST /type",
          "POST /snapshot",
          "POST /click",
          "POST /snapshot",
          "GET /read",
        ]);
      } finally {
        computerServer.stop(true);
      }
    });
  });
});
