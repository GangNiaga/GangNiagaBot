import { createHash } from "node:crypto";
// GANGNIAGA project contract structural guard; no dependencies, no writes.
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, dirname, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
const dir = dirname(fileURLToPath(import.meta.url));
const repo = resolve(dir, "../..");
const read = (name) => JSON.parse(readFileSync(resolve(dir, name), "utf8"));
const states = new Set([
  "backlog",
  "ready",
  "in_progress",
  "review",
  "verified",
  "done",
  "blocked",
]);
const fstates = new Set([
  "unverified",
  "observed",
  "implemented",
  "verified",
  "blocked",
  "excluded",
]);
const classifications = new Set([
  "expand",
  "alternative",
  "gap-candidate",
  "conditional",
]);
const present = (s) => typeof s === "string" && s.trim().length > 0;
const allText = (a) => Array.isArray(a) && a.length > 0 && a.every(present);
const evidenceOk = (paths) =>
  allText(paths) &&
  paths.every((p) => {
    const target = resolve(repo, p);
    const rel = relative(resolve(dir, "evidence"), target);
    return (
      rel &&
      !isAbsolute(rel) &&
      !rel.startsWith("..") &&
      existsSync(target) &&
      statSync(target).isFile()
    );
  });
function validate(reg, board) {
  const errors = [];
  const fail = (m) => errors.push(m);
  if (!Array.isArray(reg.features) || !Array.isArray(board.cards))
    return ["Invalid registry or board arrays"];
  if (reg.version !== 1 || board.version !== 1)
    fail("Unexpected schema version");
  if (!/^[a-f0-9]{64}$/.test(reg.artifactSha256))
    fail("Missing valid artifact digest");
  const fm = new Map(),
    cm = new Map(),
    coverage = new Set();
  for (const f of reg.features) {
    if (!/^F\d{2,}(?:\.\d+)*$/.test(f.id) || fm.has(f.id))
      fail(`Invalid/duplicate feature: ${f.id}`);
    fm.set(f.id, f);
    if (
      !present(f.title) ||
      !present(f.anchors) ||
      !present(f.acceptance) ||
      !classifications.has(f.classification) ||
      !fstates.has(f.status) ||
      !Array.isArray(f.evidence)
    )
      fail(`Incomplete feature ${f.id}`);
    if (f.status === "verified" && !evidenceOk(f.evidence))
      fail(`Verified feature without evidence file: ${f.id}`);
    if (f.status === "excluded" && !present(f.ownerApproval))
      fail(`Excluded feature without owner approval reference: ${f.id}`);
  }
  for (let i = 1; i <= 60; i++)
    if (!fm.has(`F${String(i).padStart(2, "0")}`))
      fail(`Missing baseline feature F${i}`);
  for (const f of reg.features) {
    if (
      f.id.includes(".") &&
      (!f.parentId ||
        !fm.has(f.parentId) ||
        f.id.slice(0, f.id.lastIndexOf(".")) !== f.parentId)
    )
      fail(`Invalid feature parent ${f.id}`);
    if (
      f.status === "verified" &&
      reg.features.some(
        (x) =>
          x.parentId === f.id &&
          x.status !== "verified" &&
          x.status !== "excluded",
      )
    )
      fail(`Parent verified before its children: ${f.id}`);
  }
  for (const c of board.cards) {
    if (!/^[A-Z]+-\d+(?:\.\d+)*$/.test(c.id) || cm.has(c.id))
      fail(`Invalid/duplicate card ${c.id}`);
    cm.set(c.id, c);
    if (
      !present(c.title) ||
      !states.has(c.status) ||
      !["task", "epic"].includes(c.kind) ||
      !Number.isInteger(c.priority) ||
      !allText(c.acceptance) ||
      !allText(c.allowedPaths) ||
      !Array.isArray(c.dependsOn) ||
      !Array.isArray(c.featureIds) ||
      !Array.isArray(c.evidence)
    )
      fail(`Incomplete card ${c.id}`);
    for (const f of c.featureIds || []) {
      if (!fm.has(f)) fail(`Unknown feature ${f} on ${c.id}`);
      coverage.add(f);
    }
    if (
      c.parentId &&
      ["ready", "in_progress", "review", "verified", "done"].includes(
        c.status,
      ) &&
      c.scopeStatus !== "confirmed"
    )
      fail(`Child scope not confirmed: ${c.id}`);
    if (c.parentId && c.parentId === c.id) fail(`Self parent ${c.id}`);
    if (["in_progress", "review", "verified", "done"].includes(c.status)) {
      if (
        !present(c.owner) ||
        !present(c.branch) ||
        !present(c.worktree) ||
        !/^[a-f0-9]{40}$/.test(c.baseSha || "") ||
        !present(c.claimedAt)
      )
        fail(`Active card missing ownership/base: ${c.id}`);
      if (c.kind === "epic" && ["in_progress", "review"].includes(c.status))
        fail(`Epic must be split before active work: ${c.id}`);
    }
    if (
      ["review", "verified", "done"].includes(c.status) &&
      (!present(c.handoff) || !existsSync(resolve(repo, c.handoff)))
    )
      fail(`Missing handoff ${c.id}`);
    if (
      ["verified", "done"].includes(c.status) &&
      (!evidenceOk(c.evidence) || !present(c.review) || c.review === c.owner)
    )
      fail(`Missing evidence or independent reviewer ${c.id}`);
    if (c.status === "blocked" && (!present(c.blocker) || !present(c.nextStep)))
      fail(`Blocked card needs reason and next step: ${c.id}`);
    if (
      c.status === "done" &&
      c.id === "REL-01" &&
      reg.features.some((f) => !["verified", "excluded"].includes(f.status))
    )
      fail("Release marked done with unverified features");
  }
  for (const f of fm.keys())
    if (!coverage.has(f)) fail(`Unmapped feature ${f}`);
  for (const c of board.cards) {
    for (const d of c.dependsOn || []) {
      if (!cm.has(d)) fail(`Unknown dependency ${d} on ${c.id}`);
      else if (
        ["ready", "in_progress", "review", "verified", "done"].includes(
          c.status,
        ) &&
        cm.get(d).status !== "done"
      )
        fail(`Dependency not done: ${c.id} -> ${d}`);
    }
    if (
      c.parentId &&
      (!cm.has(c.parentId) || cm.get(c.parentId).kind !== "epic")
    )
      fail(`Invalid epic parent for ${c.id}`);
    if (c.kind === "epic" && ["verified", "done"].includes(c.status)) {
      const kids = board.cards.filter((k) => k.parentId === c.id);
      if (!kids.length || kids.some((k) => k.status !== "done"))
        fail(`Epic closed before children: ${c.id}`);
      if (
        c.featureIds.some(
          (id) => !["verified", "excluded"].includes(fm.get(id)?.status),
        )
      )
        fail(`Epic closed before features: ${c.id}`);
    }
  }
  const visiting = new Set(),
    visited = new Set();
  function dfs(id) {
    if (visiting.has(id)) {
      fail(`Dependency cycle at ${id}`);
      return;
    }
    if (visited.has(id) || !cm.has(id)) return;
    visiting.add(id);
    for (const d of cm.get(id).dependsOn || []) dfs(d);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of cm.keys()) dfs(id);
  if (
    !Number.isInteger(board.wipLimit) ||
    board.wipLimit < 1 ||
    board.wipLimit > 3
  )
    fail("Invalid WIP limit (1–3)");
  if (
    board.cards.filter((c) => ["in_progress", "review"].includes(c.status))
      .length > board.wipLimit
  )
    fail("WIP limit exceeded");
  return errors;
}
const args = process.argv.slice(2);
const reg = read("feature-registry.json"),
  board = read("kanban.json");
const errors = validate(reg, board);
const legacy = read("legacy-requirements.json");
const snapshotManifest = read(
  "reference/consolidation-2026-11-18/manifest.json",
);
function validateLegacy(crosswalk, candidateBoard) {
  const issues = [];
  const cards = new Map(candidateBoard.cards.map((c) => [c.id, c]));
  const expected = [
    ...["F", "A"].flatMap((p) =>
      Array.from({ length: 5 }, (_, i) => p + String(i + 1).padStart(2, "0")),
    ),
    ...[
      "B01",
      "B02",
      "B03",
      "C01",
      "C02",
      "R01",
      "R02",
      "R03",
      "R04",
      "R05",
      "I01",
      "I02",
      "I03",
      "I04",
    ],
  ].map((x) => `LEGACY:${x}`);
  if (
    crosswalk.workstreams.length !== 24 ||
    new Set(crosswalk.workstreams.map((x) => x.id)).size !== 24
  )
    issues.push("Legacy scope must retain exactly 24 original workstreams");
  for (const id of expected)
    if (!crosswalk.workstreams.some((x) => x.id === id))
      issues.push(`Missing legacy workstream ${id}`);
  for (const r of crosswalk.workstreams) {
    if (
      !present(r.minimumAcceptance) ||
      !allText(r.cards) ||
      !existsSync(resolve(repo, r.plan))
    )
      issues.push(`Incomplete legacy requirement ${r.id}`);
    for (const id of r.cards || []) {
      if (!cards.has(id) || !cards.get(id).legacyIds?.includes(r.id))
        issues.push(`Missing reciprocal legacy mapping ${r.id} -> ${id}`);
    }
    if (
      r.status === "verified" &&
      r.cards.some((id) => cards.get(id)?.status !== "done")
    )
      issues.push(
        `Legacy requirement verified before mapped cards done ${r.id}`,
      );
  }
  for (let n = 1; n <= 15; n++) {
    const ids = crosswalk.auditFindings[String(n)];
    if (
      !allText(ids) ||
      ids.some((id) => !cards.get(id)?.auditFindings?.includes(n))
    )
      issues.push(`Missing audit finding mapping ${n}`);
  }
  for (const item of snapshotManifest.files) {
    if (
      !existsSync(resolve(repo, item.snapshot)) ||
      createHash("sha256")
        .update(readFileSync(resolve(repo, item.snapshot)))
        .digest("hex") !== item.sha256
    )
      issues.push(`Historical acceptance snapshot changed ${item.snapshot}`);
  }
  if (
    !existsSync(resolve(repo, crosswalk.snapshot)) ||
    createHash("sha256")
      .update(readFileSync(resolve(repo, crosswalk.snapshot)))
      .digest("hex") !== crosswalk.sourceSha256
  )
    issues.push("Kilo audit snapshot changed");
  if (
    cards.get("REL-01")?.status === "done" &&
    crosswalk.workstreams.some((r) => r.status !== "verified")
  )
    issues.push("Release marked done before legacy acceptance");
  return issues;
}
errors.push(...validateLegacy(legacy, board));
function verifyLegacyLocks() {
  const issues = [];
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  const immutable = read("contract-lock.json");
  for (const [id, expected] of Object.entries(
    immutable.legacyRequirements ?? {},
  )) {
    const r = legacy.workstreams.find((x) => x.id === id);
    if (
      !r ||
      hash(JSON.stringify([r.id, r.title, r.plan, r.minimumAcceptance])) !==
        expected
    )
      issues.push(`LOCKED LEGACY REQUIREMENT CHANGED: ${id}`);
  }
  if (Object.keys(immutable.legacyRequirements ?? {}).length !== 24)
    issues.push("Missing legacy contract lock");
  if (hash(JSON.stringify(snapshotManifest)) !== immutable.referenceManifest)
    issues.push("Reference manifest changed");
  if (legacy.sourceSha256 !== immutable.kiloAuditSha256)
    issues.push("Kilo audit digest changed");
  if (legacy.workstreams.some((r) => r.cards.includes("REL-01")))
    issues.push("Legacy requirement cannot depend on release gate itself");
  return issues;
}
errors.push(...verifyLegacyLocks());

if (args.includes("--self-test")) {
  const missing = structuredClone(legacy);
  missing.workstreams.pop();
  const broken = structuredClone(legacy);
  delete broken.auditFindings["1"];
  for (const [name, c] of [
    ["missing legacy scope", missing],
    ["missing audit mapping", broken],
  ]) {
    if (!validateLegacy(c, board).length)
      errors.push(`Self-test did not reject ${name}`);
    else console.log(`SELF-TEST PASS: rejected ${name}`);
  }
}

const lock = read("contract-lock.json");
const digest = (value) =>
  createHash("sha256").update(value.replace(/\r\n/g, "\n")).digest("hex");
function validateLock(candidate) {
  const issues = [];
  for (const [path, expected] of Object.entries(lock.documents)) {
    if (
      !existsSync(resolve(repo, path)) ||
      digest(readFileSync(resolve(repo, path), "utf8")) !== expected
    )
      issues.push(
        `LOCKED PROJECT CONTRACT CHANGED: ${path}; owner-approved ADR required`,
      );
  }
  for (const [id, expected] of Object.entries(lock.requirements)) {
    const feature = candidate.features.find((f) => f.id === id);
    if (
      !feature ||
      digest(
        JSON.stringify([feature.id, feature.title, feature.acceptance]),
      ) !== expected
    )
      issues.push(
        `LOCKED FEATURE REQUIREMENT CHANGED: ${id}; owner-approved ADR required`,
      );
  }
  return issues;
}
errors.push(...validateLock(reg));
function validateManus(candidate, candidateBoard) {
  const issues = [];
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  const expansion = candidate.expansion;
  if (!expansion || hash(JSON.stringify(expansion)) !== lock.manusExpansion)
    return ["Manus expansion scope or source digest changed"];
  const cards = new Map(candidateBoard.cards.map((c) => [c.id, c]));
  const baseline = cards.get(expansion.baselineGate);
  const release = cards.get("REL-01");
  if (!cards.has(expansion.discoveryCard) || !baseline || !release)
    issues.push("Missing Manus discovery/baseline/release gate");
  if (
    baseline &&
    (!baseline.dependsOn.includes(expansion.discoveryCard) ||
      !baseline.dependsOn.includes("CORE-01"))
  )
    issues.push("Manus baseline gate weakened");
  if (
    baseline?.status === "done" &&
    candidate.features
      .filter((f) => /^F\d+$/.test(f.id) && Number(f.id.slice(1)) < 60)
      .some((f) => !["verified", "excluded"].includes(f.status))
  )
    issues.push("Manus baseline gate done before original parity acceptance");
  // ADR 0006/0008: only this exact owner-excluded epic may use a retirement verification gate.
  // It is not marked done, and its historical acceptance/mappings remain intact.
  const retirement = cards.get("RET-01");
  const retiredIds = new Set(["F94", "F95", "F96", "F97", "F98", "F99"]);
  const retiredCards = [...cards.values()].filter(
    (c) => c.id === "MCR-01" || c.id.startsWith("MCR-01."),
  );
  const retirementRef = "docs/project/adr/0006-remove-creative-studio.md";
  const retiredHistoricalDone = new Set([
    "MCR-01.1",
    "MCR-01.2",
    "MCR-01.3",
    "MCR-01.6",
  ]);
  const retirementRequired = !!lock.taskRequirements?.["RET-01"];
  const retiredGateValid =
    retirement?.kind === "task" &&
    retirementRequired &&
    release?.dependsOn.includes("RET-01") &&
    !release.dependsOn.includes("MCR-01") &&
    [...retiredIds].every((id) =>
      candidate.features.some(
        (f) =>
          f.id === id &&
          f.status === "excluded" &&
          f.ownerApproval === retirementRef,
      ),
    ) &&
    retiredCards.length === 7 &&
    retiredCards.every(
      (c) =>
        c.scopeDisposition === "owner_excluded" &&
        c.scopeDispositionRef === retirementRef &&
        c.status === (retiredHistoricalDone.has(c.id) ? "done" : "blocked"),
    );
  if (retirementRequired && !retiredGateValid)
    issues.push("ADR 0006 retirement gate or historical card state changed");
  const mappings = Object.entries(lock.manusFeatureMapping ?? {});
  if (mappings.length !== expansion.featureCount)
    issues.push("Manus mapping count mismatch");
  for (const [id, expected] of mappings) {
    const feature = candidate.features.find((f) => f.id === id);
    if (
      !feature ||
      hash(
        JSON.stringify([
          feature.source,
          feature.owningCard,
          feature.anchors,
          feature.delivery,
        ]),
      ) !== expected
    ) {
      issues.push(`Missing or changed Manus feature mapping ${id}`);
      continue;
    }
    const card = cards.get(feature.owningCard),
      parent = cards.get(card?.parentId);
    if (
      !card?.featureIds.includes(id) ||
      !card.dependsOn.includes(expansion.baselineGate) ||
      !parent?.featureIds.includes(id) ||
      !parent.dependsOn.includes(expansion.baselineGate) ||
      !(parent.id === "MCR-01" && retirementRequired
        ? retiredIds.has(id) && retiredGateValid
        : release?.dependsOn.includes(parent.id))
    )
      issues.push(`Manus feature is not gated/mapped ${id}`);
    if (card && !card.acceptance.includes(feature.acceptance))
      issues.push(`Manus card weakens acceptance ${id}`);
    if (
      feature.status === "verified" &&
      !["review", "verified", "done"].includes(card?.status)
    )
      issues.push(`Manus feature verified without owning card review ${id}`);
    if (
      card?.status === "done" &&
      !["verified", "excluded"].includes(feature.status)
    )
      issues.push(`Manus card done without feature acceptance ${id}`);
  }
  if (!release?.dependsOn.includes(expansion.baselineGate))
    issues.push("Release missing Manus baseline gate");
  for (const dep of lock.manusBaselineDependencies ?? [])
    if (!baseline?.dependsOn.includes(dep))
      issues.push(`Missing original baseline dependency ${dep}`);
  if (!existsSync(resolve(dir, "reference/manus-studio-v2.1.5/RESEARCH.md")))
    issues.push("Missing Manus reference summary");
  return issues;
}
errors.push(...validateManus(reg, board));
function validateTaskContracts(candidateBoard, candidateReg, candidateLegacy) {
  const issues = [];
  const cards = new Map(candidateBoard.cards.map((c) => [c.id, c]));
  const hash = (value) => createHash("sha256").update(value).digest("hex");
  const locked = Object.entries(lock.taskRequirements ?? {});
  if (locked.length < 154)
    issues.push("Missing locked canonical task baseline (154)");
  for (const [id, req] of locked) {
    const card = cards.get(id);
    if (!card) {
      issues.push(`LOCKED TASK REMOVED: ${id}`);
      continue;
    }
    if (
      hash(
        JSON.stringify([
          card.id,
          card.title,
          card.kind,
          card.priority,
          card.parentId ?? null,
        ]),
      ) !== req.identity
    )
      issues.push(`LOCKED TASK IDENTITY CHANGED: ${id}`);
    if (
      req.minimumAcceptance.some(
        (h) => !card.acceptance.some((a) => hash(a) === h),
      )
    )
      issues.push(`LOCKED TASK ACCEPTANCE WEAKENED: ${id}`);
    if (req.minimumDependencies.some((dep) => !card.dependsOn.includes(dep)))
      issues.push(`LOCKED TASK DEPENDENCY REMOVED: ${id}`);
    if (req.minimumFeatures.some((f) => !card.featureIds.includes(f)))
      issues.push(`LOCKED TASK FEATURE MAPPING REMOVED: ${id}`);
  }
  // An epic also waits for its children to finish; include implicit edges.
  const visiting = new Set(),
    visited = new Set();
  function visit(id) {
    if (visiting.has(id)) {
      issues.push(`Effective dependency cycle at ${id}`);
      return;
    }
    if (visited.has(id) || !cards.has(id)) return;
    visiting.add(id);
    const card = cards.get(id);
    for (const dep of [
      ...card.dependsOn,
      ...candidateBoard.cards.filter((c) => c.parentId === id).map((c) => c.id),
    ])
      visit(dep);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of cards.keys()) visit(id);
  if (cards.get("MEX-02")?.status === "done") {
    if (candidateLegacy.workstreams.some((r) => r.status !== "verified"))
      issues.push("Manus baseline gate done before original legacy acceptance");
    if (
      candidateReg.features.some(
        (f) =>
          Number(f.id.slice(1).split(".")[0]) < 60 &&
          !["verified", "excluded"].includes(f.status),
      )
    )
      issues.push(
        "Manus baseline gate done before atomic original parity acceptance",
      );
  }
  for (const f of candidateReg.features) {
    if (
      !candidateBoard.cards.some(
        (c) => c.kind === "task" && c.featureIds.includes(f.id),
      )
    )
      issues.push(`Feature has no implementation/verification task: ${f.id}`);
  }
  return issues;
}
errors.push(...validateTaskContracts(board, reg, legacy));
if (args.includes("--self-test")) {
  const removed = structuredClone(board);
  removed.cards = removed.cards.filter((c) => c.id !== "BASE-01");
  for (const c of removed.cards)
    c.dependsOn = c.dependsOn.filter((d) => d !== "BASE-01");
  const weak = structuredClone(board);
  weak.cards.find((c) => c.id === "FIX-01").acceptance = ["done"];
  const cycle = structuredClone(board);
  const child = cycle.cards.find((c) => c.id === "MOP-01.6");
  child.dependsOn.push(child.parentId);
  const premature = structuredClone(board);
  premature.cards.find((c) => c.id === "MEX-02").status = "done";
  const prematureLegacy = structuredClone(legacy);
  prematureLegacy.workstreams[0].status = "unverified";
  for (const [name, c, candidateLegacy, pattern] of [
    ["deleted original task", removed, legacy, "LOCKED TASK REMOVED"],
    [
      "weakened original acceptance",
      weak,
      legacy,
      "LOCKED TASK ACCEPTANCE WEAKENED",
    ],
    ["implicit epic cycle", cycle, legacy, "Effective dependency cycle"],
    [
      "premature legacy gate",
      premature,
      prematureLegacy,
      "before original legacy acceptance",
    ],
  ]) {
    if (
      !validateTaskContracts(c, reg, candidateLegacy).some((x) =>
        x.includes(pattern),
      )
    )
      errors.push(`Self-test did not reject ${name}`);
    else console.log(`SELF-TEST PASS: rejected ${name}`);
  }
}

if (
  args.includes("--self-test") &&
  board.cards.some((c) => c.id === "RET-01")
) {
  const cases = [
    [
      "missing retirement gate",
      (_r, b) => {
        b.cards.find((c) => c.id === "REL-01").dependsOn = b.cards
          .find((c) => c.id === "REL-01")
          .dependsOn.filter((d) => d !== "RET-01");
      },
    ],
    [
      "restored retired feature",
      (r) => {
        r.features.find((f) => f.id === "F94").status = "unverified";
      },
    ],
    [
      "wrong retirement approval",
      (r) => {
        r.features.find((f) => f.id === "F95").ownerApproval = "unrelated";
      },
    ],
    [
      "reactivated retired card",
      (_r, b) => {
        b.cards.find((c) => c.id === "MCR-01.4").status = "ready";
      },
    ],
    [
      "restored MCR release edge and reactivated child",
      (_r, b) => {
        b.cards.find((c) => c.id === "REL-01").dependsOn.push("MCR-01");
        b.cards.find((c) => c.id === "MCR-01.4").status = "ready";
      },
    ],
    [
      "restored MCR release edge alone",
      (_r, b) => {
        b.cards.find((c) => c.id === "REL-01").dependsOn.push("MCR-01");
      },
    ],
    [
      "false done on retired unfinished child",
      (_r, b) => {
        b.cards.find((c) => c.id === "MCR-01.4").status = "done";
      },
    ],
    [
      "changed historical done child",
      (_r, b) => {
        b.cards.find((c) => c.id === "MCR-01.1").status = "blocked";
      },
    ],
    [
      "unrelated missing Manus gate",
      (_r, b) => {
        const rel = b.cards.find((c) => c.id === "REL-01");
        rel.dependsOn = rel.dependsOn.filter((d) => d !== "MDV-01");
      },
    ],
  ];
  for (const [name, mutate] of cases) {
    const rr = structuredClone(reg),
      bb = structuredClone(board);
    mutate(rr, bb);
    if (!validateManus(rr, bb).length)
      errors.push(`Self-test did not reject ${name}`);
    else console.log(`SELF-TEST PASS: rejected ${name}`);
  }
}

if (args.includes("--self-test")) {
  const changed = structuredClone(reg);
  changed.expansion.bundledAddons.pop();
  const unmapped = structuredClone(board);
  const f = reg.features.find((x) => x.source === "manus-studio-v2.1.5");
  unmapped.cards.find((c) => c.id === f.owningCard).dependsOn = [];
  const weakened = structuredClone(board);
  weakened.cards.find((c) => c.id === f.owningCard).acceptance = ["done"];
  for (const [name, rr, bb] of [
    ["missing Manus addon", changed, board],
    ["missing Manus gate", reg, unmapped],
    ["weakened Manus acceptance", reg, weakened],
  ]) {
    if (!validateManus(rr, bb).length)
      errors.push(`Self-test did not reject ${name}`);
    else console.log(`SELF-TEST PASS: rejected ${name}`);
  }
}

if (args.includes("--self-test")) {
  const modified = structuredClone(reg);
  modified.features[0].acceptance = "weakened requirement";
  if (!validateLock(modified).length)
    errors.push("Self-test did not reject changed requirement");
  else console.log("SELF-TEST PASS: rejected changed requirement");
}

if (args.includes("--self-test")) {
  for (const [name, mutate] of [
    ["duplicate ID", (r, _b) => r.features.push({ ...r.features[0] })],
    [
      "false verified",
      (r, _b) => {
        r.features[0].status = "verified";
        r.features[0].evidence = [];
      },
    ],
    [
      "unmet dependency",
      (_r, b) => {
        const depCard = b.cards.find((c) =>
          b.cards.some((other) => other.dependsOn.includes(c.id)),
        );
        const consumer = b.cards.find((c) => c.dependsOn.includes(depCard.id));
        depCard.status = "backlog";
        consumer.status = "ready";
      },
    ],
    ["missing baseline", (r, _b) => r.features.shift()],
    ["cycle", (_r, b) => b.cards[0].dependsOn.push(b.cards[0].id)],
  ]) {
    const r = structuredClone(reg),
      b = structuredClone(board);
    mutate(r, b);
    if (!validate(r, b).length) errors.push(`Self-test did not reject ${name}`);
    else console.log(`SELF-TEST PASS: rejected ${name}`);
  }
}
if (args.includes("--base")) {
  const base = args[args.indexOf("--base") + 1],
    cardId = args[args.indexOf("--card") + 1];
  const card = board.cards.find((c) => c.id === cardId);
  if (!/^[a-f0-9]{40}$/.test(base || "") || !card || card.kind !== "task")
    errors.push(
      "--base requires full reviewed SHA and --card requires atomic task ID",
    );
  else {
    // Use only in a clean isolated task worktree, not the inherited dirty workspace.
    const git = (...a) =>
      execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" });
    if (card.baseSha !== base)
      errors.push("Card base SHA does not match reviewed --base");
    const names = new Set(
      [
        ...git("diff", "--name-only", "-z", base, "--").split("\0"),
        ...git("ls-files", "--others", "--exclude-standard", "-z").split("\0"),
      ].filter(Boolean),
    );
    const match = (p, g) =>
      g.endsWith("/**") ? p.startsWith(g.slice(0, -2)) : p === g;
    const protectedPaths = [
      "AGENTS.md",
      "CLAUDE.md",
      "GEMINI.md",
      "docs/project/PROJECT-CONSTITUTION.md",
      "docs/project/ARCHITECTURE.md",
      "docs/project/DESIGN-SYSTEM.md",
      "docs/project/feature-registry.json",
      "docs/project/contract-lock.json",
      "docs/project/legacy-requirements.json",
      "docs/project/MANUS-EXPANSION.md",
      "docs/project/reference/**",
      "docs/project/adr/**",
      "docs/project/check-project.mjs",
      ".github/**",
      "server/drizzle/**",
      "server/src/auth/**",
      "server/src/access/**",
      "server/src/computer/**",
      "server/src/routing/**",
      "package.json",
      "bun.lock",
      "bun.lockb",
    ];
    for (const p of names) {
      if (!card.allowedPaths.some((g) => match(p, g)))
        errors.push(`Out-of-scope path ${p}`);
      if (protectedPaths.some((g) => match(p, g)))
        errors.push(`Protected path needs explicit human review: ${p}`);
    }
  }
}
if (args.includes("--board")) {
  for (const c of board.cards)
    console.log(`P${c.priority} ${c.status.padEnd(12)} ${c.id} ${c.title}`);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    "PROJECT STRUCTURE PASS: " +
      reg.features.length +
      " feature records; " +
      board.cards.length +
      " cards. This is not product verification.",
  );
