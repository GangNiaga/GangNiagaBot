---
name: gangniaga-mcp-setup
description: Configure and install MCP servers for GangNiagaBot development stack
---

# GangNiaga MCP Setup Skill

Use this skill to install and configure Model Context Protocol (MCP) servers relevant to the GangNiagaBot stack: Bun/TypeScript, Supabase, Vercel, Playwright, and GitHub.

## ⚠️ Important limitation

This skill **documents and configures** MCP servers. It cannot self-install MCP servers into your AI client — you must add them to your MCP client (Claude Desktop, VS Code, Cursor, Cline, etc.) using the commands below.

## Recommended MCP servers for GangNiagaBot

| Server | Purpose | Install command | Config |
|--------|---------|-----------------|--------|
| **filesystem** (official) | Read/write project files | `npx -y @modelcontextprotocol/server-filesystem` | Local paths |
| **git** (official) | Git operations, status, log | `npx -y @modelcontextprotocol/server-git` | Repo path |
| **memory** (official) | Persistent context/memory | `npx -y @modelcontextprotocol/server-memory` | Local storage |
| **sequentialthinking** (official) | Complex reasoning steps | `npx -y @modelcontextprotocol/server-sequentialthinking` | — |
| **Context7** | Version-specific docs lookup | `npx -y @upstash/context7-mcp` | `https://mcp.context7.com` |
| **Vercel MCP** | Vercel deploy/project mgmt | `npx -y add-mcp https://mcp.vercel.com -g` | `https://mcp.vercel.com` |
| **Supabase MCP** | Supabase read-only metadata | `npx -y @supabase/mcp-server` | Project ref + API key |
| **Playwright MCP** | Browser automation/testing | `npx -y @playwright/mcp` | Playwright config |
| **GitHub MCP** | GitHub issues/PRs/repos | `npx -y @modelcontextprotocol/server-github` | GitHub token |

## MCP config template (`.claude/mcp.json` or client-specific)

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "D:/ChatGPT/GangNiaga/GangNiagaBot"]
    },
    "git": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-git", "--repository", "D:/ChatGPT/GangNiaga/GangNiagaBot"]
    },
    "memory": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-memory"]
    },
    "sequentialthinking": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-sequentialthinking"]
    },
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    },
    "vercel": {
      "command": "npx",
      "args": ["-y", "add-mcp", "https://mcp.vercel.com", "-g"]
    },
    "supabase": {
      "command": "npx",
      "args": ["-y", "@supabase/mcp-server"],
      "env": {
        "SUPABASE_ACCESS_TOKEN": "your-token-here"
      }
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@playwright/mcp"]
    },
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "your-token-here"
      }
    }
  }
}
```

## Security rules (from TOOLS.md)

- Never expose wildcard tools, credential dumps, or unattended destructive actions.
- Supabase MCP: read-only metadata only — no production changes.
- Vercel MCP: only for relevant staging/deploy, CI/staging/rollback before authorized deploy.
- No production data, payment, secret, deploy, publish, or push without authorization.
- MCP servers can execute arbitrary code with host permissions — only install from trusted sources.

## Verification

After adding MCP servers, run:
```
/doctor  (Claude Code)
```
Then verify each server appears in the tool list before use.