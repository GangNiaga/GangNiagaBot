# Third-Party Notices and License Compliance Record

This document records third-party software and font notices for **GangNiagaBot** (`gangniaga.my`), together with the factual clean-room and service-licensing boundaries verified on `2026-12-03`.

> **Disclaimer:** This record documents repository files, attribution obligations, and dependency scan outputs. It is an engineering compliance record and not formal legal advice.

---

## 1. Upstream Application Base — CopilotKit / OpenBot (MIT License)

GangNiagaBot's application codebase derives from CopilotKit's OpenBot repository, licensed under the **MIT License** (full text preserved in [LICENSE](./LICENSE)):

```text
MIT License

Copyright (c) 2026 CopilotKit

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Clean-Room & Exclusion Boundary (Non-Commercial / Proprietary References)

- **`nightly-labs/openbot` (v0.72.0 / v0.73.0, Electron/SolidJS, `PolyForm-Noncommercial-1.0.0`, bundled Sunshine/Moonlight `GPL-3.0`):**
  - Distinct project from `CopilotKit/OpenBot` (MIT).
  - Used strictly as an external functional parity reference. Direct source code, assets, and binaries from `nightly-labs/openbot` are excluded (`0` matches for `nightly-labs`, `polyform`, `sunshine`, or `moonlight` across `app/`, `server/`, `desktop/`, `worker/`, `agent-computer/`, `shared/`, and `extension/` as scanned on `2026-12-03`).
- **`Manus Studio` Windows MSIX (proprietary):**
  - Observed strictly as a capability reference under `docs/project/reference/manus-studio-v2.1.5/LICENSE-REVIEW.md`. No proprietary code, binaries, brand assets, or private endpoint traffic are copied or redistributed.

---

## 3. Separate Commercial Service Dependency — CopilotKit Intelligence

While the GangNiagaBot application codebase is MIT-licensed, the server runtime currently connects to **CopilotKit Intelligence** (`INTELLIGENCE_API_URL`, `INTELLIGENCE_GATEWAY_WS_URL`, `INTELLIGENCE_API_KEY`; and `COPILOTKIT_LICENSE_TOKEN` when self-hosting Intelligence).

- **Owner Disposition (`2026-12-03`, Path A):**
  - Preserve MIT attribution and third-party font notices.
  - Keep outbound product telemetry disabled in production/preview deployments via `COPILOTKIT_TELEMETRY_DISABLED=true` and `DO_NOT_TRACK=1` (overriding `OPENBOT_PRODUCT_TELEMETRY`).
  - Use an authorized CopilotKit commercial plan / valid `COPILOTKIT_LICENSE_TOKEN` for commercial production deployments of Intelligence-backed features.

---

## 4. Dependency License Scan Summary (`2026-12-03`)

- **JS/TS (`node_modules/.bun`):** `4,298` installed workspace packages scanned — `0` packages declared `GPL`, `AGPL`, `SSPL`, `PolyForm`, `BUSL`, `Noncommercial`, or `Proprietary` (predominantly `MIT` `3,431`, `Apache-2.0` `429`, `ISC` `207`, `BSD-3-Clause` `91`, `0BSD` `61`, `BSD-2-Clause` `24`, `MPL-2.0` `5`). One package (`khroma@2.1.0`) omitted a `license` field in `package.json`.
- **Rust (`desktop/src-tauri/Cargo.lock`) & Python (`agent-*/requirements.txt`):** Full automated SBOM generation remains tracked for release packaging (`REL-01`).

---

## 5. Bundled Fonts — SIL Open Font License 1.1

GangNiagaBot bundles the following web fonts under `app/src/assets/brand/`:

- **Departure Mono** (`app/src/assets/brand/pixel/departure-mono-regular.woff2`) — SIL Open Font License 1.1
- **Schibsted Grotesk** (`app/src/assets/brand/schibsted-grotesk-latin.ttf`) — SIL Open Font License 1.1

```text
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the Copyright
Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) or as
required by the license.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF OR IN CONNECTION WITH THE USE OR OTHER DEALINGS IN THE
FONT SOFTWARE.
```
