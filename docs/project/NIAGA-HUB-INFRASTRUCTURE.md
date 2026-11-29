# NIAGA-HUB infrastructure and recovery

Status: proposed specification, 2026-11-29. [Configuration](../configuration.md) remains operational guide; [Data Fabric](DATA-FABRIC.md) defines data authority. No host changes authorized merely by this design.

## Profiles and runtime
| Environment | Target |
| --- | --- |
| Owner preview | gn_local_preview; 3010/3001/4100 |
| Development candidate | gn_dev_preview; 3020/3002/4101 (verify availability) |
| Testing | Unique disposable DB and allocated ports |
| Production | Separately authorized Supabase |

Historical audit: gn_local_preview held 8 Bots + General Assistant -> Knowledge grant; gn_dev_preview held 4 Bots and no grant. Reverify actual process DB identity, actor/company and roster before recovery. Never reseed, delete, merge or bypass authentication. HTTP 200 frontend does not prove API readiness; diagnose 503 auth/session separately.

## P0 baseline and safety
Inventory Windows build, RAM/commit/disk, WSL distro/mounts, Podman volumes, ports/PIDs, existing launchers and backup. Extend start-local-stack.ps1: separate check/start/stop/restart/seed/migrate; explicit profile; fail closed on mismatch; only manage owned processes; bounded restart/dependency ordering. Verify authenticated reboot/reopen preserves data and grants; dev/test cannot target Owner/cloud. Record sanitized identity and exact evidence.

## Storage layout
PGDATA and Linux workloads in native Linux filesystem (verify ext4 mounts). Do not bind PGDATA to NTFS/ReFS. C: NTFS OS/untrusted downloads. ReFS Dev Drive for trusted Windows-native code/cache only after benchmark and approved reversible migration; G: illustrative, preserve existing D:/ChatGPT/GangNiaga paths. Defender performance mode not bypass. No live VHDX/DB copying as consistent backup.

## Provisioning and availability
Evaluate WinGet DSC base software vs separate approved host settings; pin versions, inspect resources, secrets separate. Developer Mode, Windows sudo and .wslconfig changes require scope approval. Use Windows power plan and service/Task Scheduler supervision, not PowerToys Awake as reliable 24/7 supervisor. Record controlled updates, host restart recovery, runtime and DB recovery. Benchmark Podman isolated sandboxes before Kiri beta; no Docker socket or unrestricted host access for agents. Tailscale private access / Cloudflare Tunnel webhook candidate only after auth, TLS, commercial terms and threat model review; no public dev preview. No recurring costs without approval.

## Recovery acceptance
Consistent native snapshots + encrypted backup per Data Fabric, distinct keys/access, isolated restore, test host provisioning with no secrets in config, RPO/RTO measured. Verify app startup, 8 expected Bot IDs/grants and authorized artifacts. A software install or upload is not disaster recovery. Proposed changes require exact task contract and independent review.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

### Execution and rollback
Inventory current OS version, physical/commit memory, disk space/filesystem, WSL distributions and Podman volumes, service PIDs, port ownership and actual database identity without printing credentials. Separate owner profile, dev, disposable tests and production with explicit launch configuration. Preserve current paths and data. Any process stop targets only identified owned service.
For provisioning evaluate reproducible WinGet DSC with pinned software and separately approved host settings; compare trusted Windows-native workloads on existing disk vs ReFS Dev Drive using same build/test dataset. Do not partition or move PGDATA. WSL memory/CPU caps and service supervision must be measured; test host restart, dependency readiness, stale PID and duplicate start rejection, recovery of authenticated Owner roster and grants. Record rollback configuration and restore test before changing infrastructure.
Kiri, Tailscale and Cloudflare are optional benchmark/review candidates, no automatic installation or public exposure. Keep secrets out of manifests and transcripts. Verified local backup restore is prerequisite to migration.

Related: [DATA-FABRIC.md](DATA-FABRIC.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
