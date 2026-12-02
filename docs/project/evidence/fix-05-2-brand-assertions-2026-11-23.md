# FIX-05.2 Brand Assertions Evidence

**Branch**: feat/GN-FIX-05-2-brand-assertions  
**Worktree**: D:/ChatGPT/GN-worktrees/GN-FIX-05-2  
**Date**: 2026-11-23  
**FIX-05.2 Reviewer**: ses_df7232197ffecoxawyr7gtVrE7  

## Test Results

### RED (stale OpenBot expectations)
- Command: `bun --no-env-file test app/tests/onboarding-frame.test.tsx app/tests/setup-checklist.test.tsx` (Win32 Bun 1.4.2)
- Result: **36 pass, 3 fail, 168 assertions, 4.17s, exit 1**
- Cause: three stale OpenBot expectations in onboarding-frame and setup-checklist

### GREEN (exact configured brand)
- Command: `bun --no-env-file test app/tests/onboarding-frame.test.tsx app/tests/setup-checklist.test.tsx` (Win32 Bun 1.4.2)
- Result: **39 pass, 0 fail, 171 assertions, 3.36s, exit 0**
- Test file SHA256:
  - `app/tests/onboarding-frame.test.tsx`: `3725815C56C5985D6EDCA5523F4D3F39F5A43F50285541E27B00627DB54F9275`
  - `app/tests/setup-checklist.test.tsx`: `2591F958249615CFE23BF4B8EA27104769796B3932B37488ED854293C6FBB2FF`
- Fixture SHA256 (ignored generated config): `B78B16DEA536CA133F67D096018B83FAA83738573724886FAC6CC1C39F3F5EA1`
- Actual brand: **GangNiagaBot**

## Verification

- **Installed Biome check**: `./node_modules/.bin/biome.exe check --max-diagnostics=5` with both test paths — pass
- `git diff --check`: pass
- Changes limited to: sorted `appConfig` imports and three old brand expectations updated to configured GangNiagaBot; all branch logic, existing assertions, test cases and unrelated fixture text preserved
- No canonical source integration or live effects

## Review

- Reviewer: `ses_df7232197ffecoxawyr7gtVrE7`
- Action: explicit `APPROVE` against exact test SHA and actual fixture
- Status: verified after review

## Acceptance Criteria

Exact configured brand assertions in onboarding-frame and setup-checklist preserved all 39 tests and actual independent approval. Test SHA256s as recorded, base 92e0037062505ec6b694c57017bef9f214c65182. Actual 39/39, 171 assertions, same fixture brand GangNiagaBot, exit 0.