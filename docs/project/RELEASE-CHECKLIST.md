# Release acceptance checklist

> **Skop kecil bukan penerimaan produk penuh.** PWA atau perubahan UI boleh dikeluarkan sebagai release frontend berasingan selepas revisi, CI, kelulusan dan alias domain disahkan. Itu tidak menggantikan bukti backend, akses selepas log masuk, signing/rollback desktop atau kelulusan produk yang diperlukan. [Status ciri](../handbook/status.md) ialah ringkasan pembaca; rekod pelepasan dan bukti revisi kekal berasingan.

**Additional gate proposal:** ADR 0008 retains all original release criteria; RET-01, PIX-01–03, LIVE-01–03, CEO-01 and OPR-01 must complete and be independently verified. No release or scope acceptance on draft.

**Release scope:** [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) does not waive REL-01 or add unapproved release requirements. New CEO/knowledge pilots remain separate candidates unless accepted through change control. Exact revision and actual gate evidence required.

- [ ] All 24 legacy workstreams / G01–G16, X01–X10, C-UI1–C-UI7 traced to canonical cards; all applicable original acceptance verified. FIX-01–08 and ADV-01 completed at required scope. No release from parity count alone.
Owner/coordinator fills this for an actual release. Empty checkbox means NOT_RUN; record evidence links, revision and reviewer. Do not check based on a previous unrelated run.
- [ ] BASE-01 baseline preservation and reviewed commit ownership
- [ ] REA scope and all reference hypotheses dispositioned; atomic feature registry complete for target digest; license dispositions recorded
- [ ] All existing functions pass regressions and all required alternatives verified, no missing/unknown required parity IDs
- [ ] Security: tenant and actor isolation, deny boundaries, egress and sandbox, provenance, OAuth scopes, approvals/audit, budget and cancellation; adversarial tests
- [ ] DB migration on disposable real PostgreSQL, forwards, recovery and restore; no production mutation
- [ ] Browser authenticated E2E for intended user flows, failure/retry/reopen and independent review
- [ ] Native install/build/signature/update and rollback tested where applicable
- [ ] Real provider/live tests explicitly authorized; conditional readiness accurately displayed
- [ ] EN/BM, dark/light, keyboard, mobile/desktop UX; brand preserved
- [ ] CI passes on exact revision and required reviewer checks, existing release gates preserved
- [ ] Dependency and license/SBOM review, secrets scan, deployment configuration and budget checked
- [ ] Staging smoke, monitoring, backup/recovery, deployment approval recorded
- [ ] Owner's explicit go/no-go decision, release notes and actionable known limitations
No checkbox above is automatically checked by local documentation validation. Production verification is separate.

- [ ] Manus MEX-01/MEX-02 complete; all installed applicable capabilities F61–F109 and atomic children verified, eight expansion epics accepted. All 12 bundled add-ons and 14 Data API families individually traced, 12 unsupported Windows IDs assessed, licensing/provider dispositions recorded. No release on static claims or conditional provider placeholders.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

No candidate specification, documentation count, fixture success or worker process establishes release readiness. Require exact revision, authenticated E2E, licensing, signing, recovery and Owner release decision.

Related: [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md), [NIAGA-HUB-INFRASTRUCTURE.md](NIAGA-HUB-INFRASTRUCTURE.md).
