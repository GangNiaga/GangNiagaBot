# Research: Skills, Plugins, dan MCP Servers untuk GangNiagaBot

**Tarikh research:** 9 Disember 2026  
**Sumber:** GitHub (modelcontextprotocol, upstash, vercel, microsoft, supabase, code.claude.com)  
**Projek:** GangNiagaBot — OpenBot parity, Bun/TypeScript, Supabase, Vercel, Playwright, AG-UI/ACP

---

## 1. Keterbidanan (Important)

Saya (AI agent) **tidak boleh self-install skill, plugin, atau MCP server**. Skills dan MCP servers adalah kapasiti platform/client (Claude Code, Claude Desktop, VS Code, Cursor, Cline, etc.) yang dikawal oleh pengguna, bukan sesuatu yang AI boleh modify sendiri.

Yang saya boleh buat:
- Research Gitberg dan cadangkan server yang relevan.
- Buat fail `SKILL.md` di `.claude/skills/` untuk workflow projek ini (fail baru, bukan modify inherited files).
- Buat template konfigurasi MCP (`.claude/mcp.json`) untuk pelanggan letak di client mereka.
- Beri arahan install dan konfigurasi.

---

## 2. Official MCP Servers (modelcontextprotocol/servers)

Repo: `github.com/modelcontextprotocol/servers` (src/ folder)

| Server | Fungsi | Install command |
|--------|--------|-----------------|
| filesystem | Read/write fail project | `npx -y @modelcontextprotocol/server-filesystem <path>` |
| git | Git operations (status, log, diff, branch) | `npx -y @modelcontextprotocol/server-git --repository <path>` |
| memory | Persistent context/memory | `npx -y @modelcontextprotocol/server-memory` |
| sequentialthinking | Reasoning bertahap untuk tugas kompleks | `npx -y @modelcontextprotocol/server-sequentialthinking` |
| time | Masa dan timezone untuk timestamp | `npx -y @modelcontextprotocol/server-time` |
| everything | Gabungan semua server official | `npx -y @modelcontextprotocol/server-everything` |
| fetch | HTTP fetch untuk web content | `npx -y @modelcontextprotocol/server-fetch` |

---

## 3. MCP Servers Relevan untuk Stack GangNiagaBot

### Context7 (upstash/context7) — 66.2k stars
Repo: `github.com/upstash/context7`  
Fungsi: Dokumen versi-specific untuk AI agents (Bun, TypeScript, Supabase, Vercel, Playwright, dll).  
Install: `npx -y @upstash/context7-mcp`  
Tools: `resolve-library-id`, `query-docs`  
Relevansi: Tinggi — Projek guna banyak library. Context7 menghalang hallucinated APIs.

### Vercel MCP
Repo: `github.com/vercel` (mcp.vercel.com)  
Fungsi: Manage Vercel projects, deployments, environments.  
Install: `npx -y add-mcp https://mcp.vercel.com -g`  
Endpoint: `https://mcp.vercel.com`  
Relevansi: Tinggi — Projek deploy pada Vercel. Hanya staging, tidak production tanpa kebenaran.

### Supabase MCP (supabase/mcp)
Repo: `github.com/supabase`  
Fungsi: Read-only Supabase metadata (migrations, RLS, ACL).  
Relevansi: Tinggi — Projek guna Supabase + PostgreSQL. Read-only sahaja.

### Playwright MCP (microsoft/playwright-mcp)
Repo: `github.com/microsoft/playwright-mcp`  
Fungsi: Browser automation dan E2E testing.  
Relevansi: Tinggi — Projek sudah ada `.playwright-mcp/` dan guna Playwright untuk testing.

### GitHub MCP (modelcontextprotocol/servers)
Fungsi: GitHub issues, PRs, repos, kanban projection.  
Relevansi: Medium — Untuk manage kanban.json via GitHub Projects (optional projection).

---

## 4. Claude Code Skills

Docs: `code.claude.com/docs/en/skills`  
Skills adalah fail `SKILL.md` dengan frontmatter, dimuatkan hanya ketika digunakan.

| Lokasi | Nama command | Contoh |
|--------|--------------|--------|
| `.claude/skills/<name>/SKILL.md` | `/<name>` | `.claude/skills/gangniaga-kanban/SKILL.md` → `/gangniaga-kanban` |
| `~/.claude/skills/<name>/SKILL.md` | `/<name>` | Global skill |

Skills tersedia dalam repositori ini (dicipta oleh research ini):
- `.claude/skills/gangniaga-kanban/SKILL.md` — manage kanban.json cards
- `.claude/skills/gangniaga-mcp-setup/SKILL.md` — configure MCP servers

TOOLS.md juga senaraikan skills lokal yang tersedia:
- `reverse-engineer-anything (v59)`, `rea-web-forensics` — OpenBot REA
- `writing-plans`, `executing-plans`, `dispatching-parallel-agents`, `subagent-driven-development` — planning
- `using-git-worktrees`, `finishing-a-development-branch` — isolated work
- `test-driven-development`, `systematic-debugging` — implementation
- `copilotkit`, `copilotkit-cli`, `intelligence-docs`, `typesafe-ai` — agent/runtime
- `supabase`, `supabase-postgres-best-practices` — database
- `vercel-react-best-practices`, `web-design-guidelines`, `vercel-react-native-skills` — UI
- `requesting-code-review`, `receiving-code-review`, `verification-before-completion` — review
- `security-review` — security

---

## 5. Fail yang Dicipta dalam Research Ini

| Path | Jenis | Isi |
|------|-------|-----|
| `.claude/skills/gangniaga-kanban/SKILL.md` | Claude Code Skill | Manage kanban.json cards, acceptance, verification |
| `.claude/skills/gangniaga-mcp-setup/SKILL.md` | Claude Code Skill | Install/configure MCP servers untuk stack ini |
| `.claude/mcp.json` | MCP Config Template | Konfigurasi semua MCP server relevan |
| `docs/project/MCP-SKILLS-RESEARCH.md` | Research Report | Laporan ini |

---

## 6. Cara Install MCP Server (untuk pelanggan)

### Claude Code
1. Edit `~/.claude/mcp.json` atau `.claude/mcp.json`.
2. Tambah entri dari `.claude/mcp.json`.
3. Run `/doctor` untuk verify.
4. Confirm setiap server muncul dalam tool list.

### Claude Desktop
1. `Settings > Developer > Edit Config (mcp.json)`.
2. Tambah entri MCP server.
3. Restart Claude Desktop.

### VS Code / Cursor / Cline
1. Buka MCP settings.
2. Add server dengan command dan args dari `.claude/mcp.json`.
3. Restart editor.

### Contoh install manual (terminal)
```powershell
npx -y @modelcontextprotocol/server-filesystem "D:\ChatGPT\GangNiaga\GangNiagaBot"
npx -y @modelcontextprotocol/server-git --repository "D:\ChatGPT\GangNiaga\GangNiagaBot"
npx -y @upstash/context7-mcp
npx -y add-mcp https://mcp.vercel.com -g
npx -y @playwright/mcp
```

---

## 7. Security & Governance

- Jangan expose wildcard tools, credential dumps, atau unattended destructive actions.
- Supabase MCP: read-only metadata sahaja. Tidak ada production changes.
- Vercel MCP: hanya staging/deploy yang relevan. CI/staging/rollback sebelum authorized deploy.
- No production data, payment, secret, deploy, publish, atau push tanpa kebenaran.
- MCP servers boleh execute arbitrary code dengan izin host yang sama — install hanya dari sumber tepercaya.
- GitHub MCP: optional projection, tidak jadi second status authority. kanban.json tetap source of truth.
- Semua perubahan memerlukan owner-approved ADR dan independent review.

---

## 8. Kesimpulan dan Cadangan Langkah Seterusnya

1. Install MCP servers utama: filesystem, git, memory, sequentialthinking, context7, playwright.
2. Gunakan skill `gangniaga-kanban` sebelum implementation — check `kanban.json` untuk READY card.
3. Gunakan skill `gangniaga-mcp-setup` sebagai panduan install MCP server di client anda.
4. Tidak ada install paksaan — TOOLS.md emphasize "curated shortlist, not a command to install everything."
5. Semua perubahan memerlukan owner approval melalui change control dan ADR.

---
*Research berdasarkan: modelcontextprotocol/servers, upstash/context7, vercel mcp docs, code.claude.com skills docs, GitHub awesome-mcp-servers (archived).*