# One Bot per file

A file in here declares one Bot, and the loader reads it alongside `../agents.yaml`.

The personal package starts with one Bot, the Personal Assistant in `../agents.yaml`. To add
another, write a file here in the same shape, or copy one from
[`../../fintech/catalog`](../../fintech/catalog). To remove one, delete its file.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Personal example agents remain separate from company CEO and shared knowledge. Preserve user-specific scope and privacy.

Related: [COMPANY-BRAIN.md](../../../docs/project/COMPANY-BRAIN.md), [OWNER-EXECUTION-ALIGNMENT.md](../../../docs/project/OWNER-EXECUTION-ALIGNMENT.md).
