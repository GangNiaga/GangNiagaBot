# Autopilot M1 Harness Remediation & Verification — 2026-11-26

- **Date:** 2026-11-26
- **Target directory:** `D:\ChatGPT\GangNiaga\.autopilot`
- **Canonical repository protected:** `D:\ChatGPT\GangNiaga\GangNiagaBot` (`docs/project/kanban.json` and `docs/project/HANDOVER.md` untouched; live coordinator/workers were NOT executed against live `kanban.json`)
- **Kilo Code implementation session:** `ses_deb7f8e93ffe8s85gcRyV867Wr` (`kilo run --dir D:\ChatGPT\GangNiaga\.autopilot --agent code --auto --format json`)
- **Independent Kilo review session:** `ses_deb7a0d2bffeBWf91ZP5r0AI6L` (`kilo run --dir D:\ChatGPT\GangNiaga\.autopilot --agent plan --format json`) — **`VERDICT: APPROVE`**
- **Deterministic verification receipt (`agy-verify.cmd`):** exit code `0`, `stable: true` (`<local-quality-state>\3620c7fbc1e2290969c7f1f641b383b1be83f11bfde7a46abcb84af36933f755\receipt.json`), **21/21 unit tests passed in 8.052s (`0` skipped, `0` failed)**

---

## 1. Before / After SHA-256 Digests (`D:\ChatGPT\GangNiaga\.autopilot\*.py`)

| File | Initial SHA-256 (`kilo-m1.log`) | Final Verified SHA-256 | Modified in M1 Finish |
|---|---|---|---|
| `autopilot.py` | `2d2860368edc9fc2626c53eb20bfc21c0eed0df08c70a6eba39450f297c0a02d` | `6b874959a4d007a50e84b8cf7f83fcadee29b3402d7e83d9a371042759f166d6` | Yes (`attempted` cycle tracking & WIP-safe batch selection) |
| `kb_lock.py` | `120338e04c5f15424e7ebbb1e5bdcc80821a517c51450d72bbfe42e15fd563b7` | `120338e04c5f15424e7ebbb1e5bdcc80821a517c51450d72bbfe42e15fd563b7` | Unchanged (verified compliant) |
| `launch.py` | `fcfe60fb5771e9ad890c5fe0ee0225e7db98c50851233ed4f119084f842d16a4` | `fcfe60fb5771e9ad890c5fe0ee0225e7db98c50851233ed4f119084f842d16a4` | Unchanged (thin wrapper) |
| `launch_swarm.py` | `0d4ddd2679ee6e9f69212372a9b52978abdcc7c9b0dde874915947e884dabce9` | `0d4ddd2679ee6e9f69212372a9b52978abdcc7c9b0dde874915947e884dabce9` | Unchanged (verified compliant) |
| `test_library_coordinator.py` | `0e04f56174a7e331acc8892f5503ac1c9b19a1df5f1fa0410173d1a904660e07` | `0bfedd627359c0bfe4614329f79d1ec7af3ce3c1ea397846fab6f394c4ecc886` | Yes (+1 coordinator cycle/WIP termination test) |
| `test_parallel_workers.py` | `af6dc3e20b98654eb996eb611bde8e8775c8643cdee6488e20014494b07bcb2e` | `e953302dda0befaaed19504924d3376de42bf8b46e0907046b4a89a69d234871` | Yes (`server/src/routing/**` vs `routing-extra` boundary assertions) |
| `worker_integrator.py` | `1dedba4fa8a3874ceeb1aabb57b090560971cbd2af2facbd6ef1d0e8c7a3cb42` | `97991bf7c140e677a84676a161205de68e21045a712528b840fea25597864cd9` | Yes (`match_glob` `g[:-3]` + `/` prefix boundary) |
| `worker_sec01.py` | `9cae93250f1436223462c9739f3022ee534a4500ad5f917827be6fae6131b3d7` | `9cae93250f1436223462c9739f3022ee534a4500ad5f917827be6fae6131b3d7` | Unchanged (verified compliant) |

---

## 2. M1 Contract Verification Matrix (F2–F7)

| Contract | Status | Code & Unit Test Citations (verified by `ses_deb7a0d2bffeBWf91ZP5r0AI6L`) |
|---|---|---|
| **F2 — Windows lock handle safety (`O_NOINHERIT` + `LK_UNLCK`)** | Verified (`APPROVE`) | `kb_lock.py:64` opens `kanban.lock` with `getattr(os, "O_NOINHERIT", 0)`; `kb_lock.py:96-100` explicitly calls `msvcrt.locking(..., msvcrt.LK_UNLCK, 1)` (Windows) / `fcntl.flock(..., fcntl.LOCK_UN)` (POSIX) before closing; lock is scoped strictly inside `update_kanban_locked` (`kb_lock.py:128`) and never held across child `kilo`/`bun` processes. Tested in `test_library_coordinator.py:178-199` (`test_process_lock_o_noinherit_and_explicit_unlock_across_child`). |
| **F3 — Stalled `codex-*` takeover, cycle termination & WIP cap** | Verified (`APPROVE`) | `kb_lock.py:33-35` (`is_stalled_codex`), `autopilot.py:235-237` (`_eligible_claim`), `launch_swarm.py:15-25` (`preflight_sync`), and `autopilot.py:477-495` (`attempted` set across cycles prevents infinite re-claim when a card lands in `review`; `cur_active` vs `wip_limit` prevents `max(1, ...)` overfilling or spinning when foreign active cards saturate `wipLimit`). Tested in `test_library_coordinator.py:73-98` and `test_library_coordinator.py:114-169` (`test_main_terminates_without_reclaiming_review_or_overfilling_wip`). |
| **F4 — `worker_sec01.py` non-zero exit & skipped-test block** | Verified (`APPROVE`) | `worker_sec01.py:108-114` sets `all_passed = False` whenever `rc != 0` or `has_skipped_tests(output)` (`\b[1-9]\d*\s+skip(?:ped)?\b`); `worker_sec01.py:125-128` records failure evidence while leaving the card in `in_progress` (never promoting to `review`). Tested in `test_parallel_workers.py:50-92`. |
| **F5 — Prose/markdown-tolerant `VERDICT` parser & `INCONCLUSIVE` state** | Verified (`APPROVE`) | `autopilot.py:36` (`VERDICT_RE`), `autopilot.py:299-313` (`extract_verdicts` / `approved_review`), `autopilot.py:111-141` (`extract_kilo_output` step buffer reset), and `autopilot.py:404-434` (`--session` clarify pass followed by `INCONCLUSIVE` rather than mislabeling missing tokens as `CHANGES_REQUIRED`). Tested in `test_library_coordinator.py:201-263`. |
| **F6 — `worker_integrator.py` `/**` boundary glob, DB env hygiene & dirty-main guard** | Verified (`APPROVE`) | `worker_integrator.py:34-40` (`match_glob` computes `prefix = g[:-3]` and checks `p == prefix or p.startswith(prefix + "/")`, preventing `server/src/routing/**` from matching `server/src/routing-extra/foo.ts`), `worker_integrator.py:82-88` (`run_check` pops `DATABASE_URL`, injects `TEST_DATABASE_URL`, rejects skipped tests), and `worker_integrator.py:144` (refuses to overwrite inherited dirty edits in main checkout). Tested in `test_parallel_workers.py:125-214`. |
| **F7 — File handle hygiene & thin `launch.py` wrapper** | Verified (`APPROVE`) | Context-managed `with open(...)` across `autopilot.py:41, 443-449`, `worker_sec01.py:31`, `worker_integrator.py:29-30`, and `launch_swarm.py:35-39`; `launch.py:1-5` is a 5-line wrapper delegating directly to `launch_swarm.main()`. Tested in `test_parallel_workers.py:216-238`. |

---

## 3. Evidence Classification (AGY Operating Contract)

### OBSERVED
- `agy-verify.cmd --cwd D:\ChatGPT\GangNiaga\.autopilot -- python -m unittest discover -s . -p "test_*.py" -v` exited `0` (`stable: true`, receipt `3620c7fbc1e2290969c7f1f641b383b1be83f11bfde7a46abcb84af36933f755\receipt.json`), running **21 tests in 8.052s (`OK`, 0 skipped, 0 failed)** (`11` in `test_library_coordinator.py` + `10` in `test_parallel_workers.py`) at `2026-11-26T05:04+08:00`.
- `python -m py_compile` succeeded with 0 errors across all 8 `.autopilot/*.py` modules (verified in `ses_deb7f8e93ffe8s85gcRyV867Wr`).
- Independent Kilo `--agent plan` session `ses_deb7a0d2bffeBWf91ZP5r0AI6L` reviewed all 8 `.autopilot/*.py` files read-only and returned standalone `VERDICT: APPROVE`.

### INFERRED
- Under live multi-card swarm execution (`max_cycles=None`), `autopilot.py` will terminate cleanly after attempting eligible cards once per coordinator invocation rather than looping on cards left in `review` or over-allocating `ready` cards against saturated foreign WIP slots, inferred from the unit-tested state transitions in `test_main_terminates_without_reclaiming_review_or_overfilling_wip`.

### NOT TESTED
- Live execution of `launch_swarm.py`, `autopilot.py`, `worker_sec01.py`, or `worker_integrator.py` against the canonical `D:\ChatGPT\GangNiaga\GangNiagaBot\docs\project\kanban.json` board and live Podman PostgreSQL container (`gn-fix07-pg-01a20877`), intentionally excluded per safety rules to preserve the live board and dirty working tree.

### FAILED
- None in final verification (`0` test failures, `0` review blockers). Note on earlier diagnostic iterations: multi-line CLI arguments passed through Windows `kilo.cmd` were truncated at `\n` by `cmd.exe`, causing earlier Kilo invocations (`ses_deb8dcf30ffeEVTbFfD8nhzi6k`, `ses_deb8bbf3affeIfPjHdkby0HsyQ`, `ses_deb85061bffe3i1c7TFeakxGv6`) to receive incomplete prompts; normalizing prompts to single-line strings resolved the truncation completely in `ses_deb7f8e93ffe8s85gcRyV867Wr` and `ses_deb7a0d2bffeBWf91ZP5r0AI6L`.
