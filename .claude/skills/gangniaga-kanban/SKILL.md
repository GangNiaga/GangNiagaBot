---
name: gangniaga-kanban
description: Manage GangNiagaBot kanban cards (kanban.json) with scope, acceptance, and verification
---

# GangNiaga Kanban Skill

Use this skill to inspect, claim, update, and verify kanban cards in `docs/project/kanban.json` for the GangNiagaBot project.

## When to use

- Before starting any implementation task: check `kanban.json` for a READY card.
- When claiming a card: record owner, branch, worktree, base SHA, and claimedAt.
- When completing a card: attach evidence, update status, request independent review.
- When no READY card exists: follow SESSION-PROMPT.md section 2 (promote dependency-satisfied P0 backlog or do bounded read-only unblock).

## Rules (from AGENTS.md / TOOLS.md)

- One card, one accountable owner, scoped branch/worktree after baseline.
- Never hardcode BASE-01 or REA-01 as startup tasks — recheck live kanban.json and Git.
- Never reset, stash, mass-stage, or clean inherited work.
- Structural PASS from `check-project.mjs` does not prove implemented functionality.
- No code change for read-only research tasks.
- Changes require owner-approved ADR; never bypass security, scope, or release gates.
- Update card/handoff via coordinator only after verification and independent review.

## Commands

### 1. List READY cards

```
node -e "
const k = require('./docs/project/kanban.json');
const ready = k.cards.filter(c => c.status === 'ready');
console.log(JSON.stringify(ready.map(c => ({ id: c.id, title: c.title, priority: c.priority, dependsOn: c.dependsOn })), null, 2));
"
```

### 2. Check card status and dependencies

```
node -e "
const k = require('./docs/project/kanban.json');
const card = k.cards.find(c => c.id === process.argv[2]);
if (!card) { console.error('Card not found'); process.exit(1); }
console.log(JSON.stringify(card, null, 2));
" CARD-ID
```

### 3. Verify self-test and board

```
node docs/project/check-project.mjs --self-test
node docs/project/check-project.mjs --board
```

## Output format

Always return:
- Card ID, title, status, priority, dependsOn
- allowedPaths and suggestedAreas
- Acceptance criteria (verbatim from kanban.json)
- Evidence files and review session IDs
- Blocker status if any