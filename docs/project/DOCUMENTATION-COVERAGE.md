# Documentation coverage and authority

Register dimulakan pada 29 November 2026. Lihat [audit penyelarasan 7 Disember](DOCUMENTATION-ALIGNMENT.md) untuk skop semasa; ini bukan board, ADR atau bukti implementasi.

## Entry points
- Pembaca: [Dokumentasi GangNiagaBot](../handbook/README.md) dan [Status ciri](../handbook/status.md). Hanya handbook pembaca sesuai untuk keluaran dokumentasi awam; jangan sertakan semua docs/project/ atau projek saudara.
- Workspace: [README](../../../README.md) and [workspace AGENTS](../../../AGENTS.md).
- Bot: [START-HERE](START-HERE.md), [Owner crosswalk](OWNER-EXECUTION-ALIGNMENT.md), [change control](CHANGE-CONTROL.md).
- OpenMuse: [README](../../../GangNiaga-OpenMuse/README.md), [roadmap](../../../GangNiaga-OpenMuse/ROADMAP.md).
- PILOTKIT: [README](../../../PILOTKIT/README.md).
- [Master Execution Tracker](../../../Master-Execution-Tracker/README.md).

## Handling rules
| Class | Handling |
| --- | --- |
| Protected contracts | Preserve bytes. Locked agent instructions already route to START-HERE. Material change needs accepted ADR and reviewed lock update. |
| Active guidance | Live board and current owner crosswalk; assigned scope and exact evidence. |
| Proposed expansion | Candidate specs are not approved implementation. |
| Historical/reference/evidence | Preserve dated facts, hashes, acceptance and receipts; not active instructions. |
| Scoped guides/templates | Retain domain behavior and apply current authority on use. |
| Sibling repos | Keep runtime, data, billing and acceptance independent. |

The inventory in DOCUMENTATION-INVENTORY.json classifies Git-visible Markdown paths in three repos, workspace/tracker top-level files, research and legacy Kilo/Codex work records. Classification is mechanical, not a semantic proof. Every path inherits these handling rules. Do not rewrite historical evidence or duplicate protected entry points. Record any conflict for review. No task status or production authorization follows from this register.

## Verification
Run canonical guard and review exact revisions. Source-wide semantic consistency, external link validity and product readiness require separate evidence.

## Verification and recovery checkpoint

Current structural/semantic review outcomes, scoped Git staging and remaining limitations are recorded in [alignment completion receipt](DOCUMENTATION-ALIGNMENT-RECEIPT.md). The original historical research and credential-flagged evidence remain local; no public redistribution is authorized.
