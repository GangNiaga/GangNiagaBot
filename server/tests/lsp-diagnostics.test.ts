import { expect, test } from "bun:test";
import type { AgentProfileStore } from "../src/agents/profile-store";
import { createApp } from "../src/app";
import type { AuthService, RoleRepository } from "../src/auth/guards";
import type { ComputerGateway } from "../src/computer/gateway";
import {
  type Diagnostic,
  DiagnosticSeverity,
  getDiagnostics,
  languageForMimeType,
  languageForPath,
  supportedLanguages,
} from "../src/computer/lsp-diagnostics";
import type { PolicyStore } from "../src/computer/policy-store";
import { loadConfig } from "../src/config";
import type { PluginStore } from "../src/plugins/store";
import { testEnvironment } from "./support/environment";

const auth: AuthService = {
  handler: () => new Response(),
  api: {
    getSession: async ({ headers }) =>
      headers.has("authorization")
        ? { user: { id: "person", email: "person@example.test" } }
        : null,
  },
};

const roles: RoleRepository = { rolesForUser: async () => ["user"] };

function makeApp(): ReturnType<typeof createApp> {
  const args: Parameters<typeof createApp> = [
    loadConfig(testEnvironment()),
    auth,
    roles,
  ];
  // The computer router only mounts when both the governed gateway and its
  // policy store are provided, so wire minimal fakes so the LSP routes exist.
  args[7] = {} as unknown as ComputerGateway;
  args[8] = {
    get: () => ({ mode: "enforce", deny: [], allow: ["true"] }),
  } as unknown as PolicyStore;
  args[9] = {
    get: async (_actor: unknown, id: string) =>
      id === "owned" ? { id: "owned", visibility: "public" } : null,
  } as unknown as AgentProfileStore;
  args[14] = {
    brokerProvider: "composio",
    listForAgent: async () => ({ tools: [] }),
  } as unknown as PluginStore;
  return createApp(...args);
}

const headers = { authorization: "Bearer test" };

/* =========================================================================
 * Unit tests: the diagnostic module itself
 * ========================================================================= */

test("supportedLanguages returns the actual source inventory", () => {
  const languages = supportedLanguages();
  // 24 registered languages: 19 upstream-aligned + 5 GangNiaga extensions (javascript,
  // python, go, java, ruby). supportedLanguages() returns the primary extension of each.
  expect(languages.length).toBe(24);
  // Verify every registered primary extension is present.
  const expected = [
    ".ts",
    ".js",
    ".py",
    ".go",
    ".rs",
    ".java",
    ".php",
    ".rb",
    ".astro",
    ".css",
    ".dockerfile",
    ".gopls",
    ".graphql",
    ".html",
    ".json",
    ".md",
    ".prisma",
    ".pyright",
    ".sql",
    ".svelte",
    ".tf",
    ".toml",
    ".vue",
    ".yaml",
  ];
  for (const lang of expected) {
    expect(languages).toContain(lang);
  }
});

test("languageForPath resolves extensions to languages", () => {
  expect(languageForPath("app/src/components/studio/studio-stage.tsx")).toBe(
    ".ts",
  );
  expect(languageForPath("server/src/computer/routes.ts")).toBe(".ts");
  expect(languageForPath("script.py")).toBe(".py");
  expect(languageForPath("main.go")).toBe(".go");
  expect(languageForPath("lib.rs")).toBe(".rs");
  expect(languageForPath("Main.java")).toBe(".java");
  expect(languageForPath("index.php")).toBe(".php");
  expect(languageForPath("Gemfile.rb")).toBe(".rb");
  expect(languageForPath("README.md")).toBe(".md");
  expect(languageForPath("Makefile")).toBeUndefined();
  expect(languageForPath("noextension")).toBeUndefined();
});

test("languageForMimeType resolves MIME types to languages", () => {
  expect(languageForMimeType("application/typescript")).toBe(".ts");
  expect(languageForMimeType("text/javascript")).toBe(".js");
  expect(languageForMimeType("text/x-python")).toBe(".py");
  expect(languageForMimeType("application/x-go")).toBe(".go");
  expect(languageForMimeType("text/x-rust")).toBe(".rs");
  expect(languageForMimeType("text/x-java")).toBe(".java");
  expect(languageForMimeType("application/x-httpd-php")).toBe(".php");
  expect(languageForMimeType("text/x-ruby")).toBe(".rb");
  expect(languageForMimeType("text/markdown")).toBe(".md");
});

test("getDiagnostics returns empty for unsupported languages", () => {
  const result = getDiagnostics("Makefile", "# Hello");
  expect(result.language).toBeUndefined();
  expect(result.diagnostics).toEqual([]);
});

test("getDiagnostics never throws on provider failure", () => {
  const result = getDiagnostics("bad.ts", "const x: any = 1;");
  expect(result.language).toBe(".ts");
  expect(Array.isArray(result.diagnostics)).toBe(true);
});

test("TypeScript diagnostics flag implicit any", () => {
  const result = getDiagnostics("example.ts", "const x: any = 1;");
  expect(result.language).toBe(".ts");
  const anyDiag = result.diagnostics.find((d) => d.code === "no-implicit-any");
  expect(anyDiag).toBeDefined();
  expect(anyDiag?.severity).toBe(DiagnosticSeverity.Warning);
  expect(anyDiag?.source).toBe("typescript");
  expect(anyDiag?.language).toBe(".ts");
});

test("TypeScript diagnostics flag missing semicolons", () => {
  const result = getDiagnostics("example.ts", "const x = 1\nconst y = 2");
  expect(result.language).toBe(".ts");
  const semiDiags = result.diagnostics.filter((d) => d.code === "semi");
  expect(semiDiags.length).toBeGreaterThanOrEqual(1);
  for (const d of semiDiags) {
    expect(d.severity).toBe(DiagnosticSeverity.Hint);
    expect(d.source).toBe("typescript");
  }
});

test("Python diagnostics flag missing indent after colon", () => {
  const result = getDiagnostics("example.py", "def foo():\nprint('hello')");
  expect(result.language).toBe(".py");
  const indentDiags = result.diagnostics.filter(
    (d) => d.code === "expected-indent",
  );
  expect(indentDiags.length).toBeGreaterThanOrEqual(1);
  for (const d of indentDiags) {
    expect(d.severity).toBe(DiagnosticSeverity.Warning);
    expect(d.source).toBe("python");
  }
});

test("Python diagnostics flag mixed tabs and spaces", () => {
  const result = getDiagnostics("example.py", "\t x = 1\n y = 2");
  expect(result.language).toBe(".py");
  const mixed = result.diagnostics.filter((d) => d.code === "mixed-indent");
  expect(mixed.length).toBeGreaterThanOrEqual(1);
  for (const d of mixed) {
    expect(d.severity).toBe(DiagnosticSeverity.Error);
    expect(d.source).toBe("python");
  }
});

test("JavaScript diagnostics flag missing semicolons", () => {
  const result = getDiagnostics("example.js", "const x = 1\nconst y = 2");
  expect(result.language).toBe(".js");
  const semiDiags = result.diagnostics.filter((d) => d.code === "semi");
  expect(semiDiags.length).toBeGreaterThanOrEqual(1);
  for (const d of semiDiags) {
    expect(d.severity).toBe(DiagnosticSeverity.Hint);
    expect(d.source).toBe("javascript");
  }
});

test("Go diagnostics produce no false positives on simple code", () => {
  const result = getDiagnostics("main.go", "package main\nfunc main() {}");
  expect(result.language).toBe(".go");
  expect(result.diagnostics).toEqual([]);
});

test("Rust diagnostics flag missing semicolons", () => {
  const result = getDiagnostics("lib.rs", "let x = 1\nfn foo() {}");
  expect(result.language).toBe(".rs");
  const semiDiags = result.diagnostics.filter((d) => d.code === "semi");
  expect(semiDiags.length).toBeGreaterThanOrEqual(1);
  for (const d of semiDiags) {
    expect(d.severity).toBe(DiagnosticSeverity.Hint);
    expect(d.source).toBe("rust");
  }
});

test("Java diagnostics flag missing semicolons", () => {
  const result = getDiagnostics(
    "Main.java",
    "public class Main {\npublic static void main(String[] args) {}}",
  );
  expect(result.language).toBe(".java");
  const semiDiags = result.diagnostics.filter((d) => d.code === "semi");
  expect(semiDiags.length).toBeGreaterThanOrEqual(1);
  for (const d of semiDiags) {
    expect(d.severity).toBe(DiagnosticSeverity.Hint);
    expect(d.source).toBe("java");
  }
});

test("PHP diagnostics flag missing semicolons", () => {
  const result = getDiagnostics(
    "index.php",
    "<?php\nfunction foo() {\necho 'hi'\n}",
  );
  expect(result.language).toBe(".php");
  const semiDiags = result.diagnostics.filter((d) => d.code === "semi");
  expect(semiDiags.length).toBeGreaterThanOrEqual(1);
  for (const d of semiDiags) {
    expect(d.severity).toBe(DiagnosticSeverity.Hint);
    expect(d.source).toBe("php");
  }
});

test("Ruby diagnostics flag missing end", () => {
  const result = getDiagnostics("Gemfile.rb", "def foo\nputs 'hi'");
  expect(result.language).toBe(".rb");
  const endDiags = result.diagnostics.filter((d) => d.code === "missing-end");
  expect(endDiags.length).toBeGreaterThanOrEqual(1);
  for (const d of endDiags) {
    expect(d.severity).toBe(DiagnosticSeverity.Hint);
    expect(d.source).toBe("ruby");
  }
});

/* =========================================================================
 * Per-language smoke coverage for upstream-aligned presets
 * ========================================================================= */

test("Astro diagnostics flag HTML-like tag patterns", () => {
  const result = getDiagnostics("component.astro", "<h1>Hello</h1>");
  expect(result.language).toBe(".astro");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("CSS diagnostics flag property-no-value", () => {
  const result = getDiagnostics("styles.css", "div { color: }");
  expect(result.language).toBe(".css");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Dockerfile diagnostics flag missing FROM image", () => {
  const result = getDiagnostics("dockerfile.dockerfile", "FROM missing-image");
  expect(result.language).toBe(".dockerfile");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Gopls diagnostics flag receiver check", () => {
  const result = getDiagnostics("utils.gopls", "func (u): Do() {}");
  expect(result.language).toBe(".gopls");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Graphql diagnostics fragment type check", () => {
  const result = getDiagnostics("query.graphql", "fragment Foo");
  expect(result.language).toBe(".graphql");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Html diagnostics flag unclosed tag", () => {
  const result = getDiagnostics("page.html", "<div");
  expect(result.language).toBe(".html");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Json diagnostics flag syntax error", () => {
  const result = getDiagnostics("data.json", "{invalid");
  expect(result.language).toBe(".json");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
  for (const d of result.diagnostics) {
    expect(d.source).toBe("json");
  }
});

test("Markdown diagnostics flag heading level", () => {
  const result = getDiagnostics("readme.md", "####### Bad heading");
  expect(result.language).toBe(".md");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Prisma diagnostics flag model syntax", () => {
  const result = getDiagnostics("schema.prisma", "model User { }");
  expect(result.language).toBe(".prisma");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Pyright diagnostics flag Any type", () => {
  const result = getDiagnostics("example.pyright", "x: any = 1");
  expect(result.language).toBe(".pyright");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Sql diagnostics flag missing semicolon", () => {
  const result = getDiagnostics("query.sql", "SELECT * FROM users");
  expect(result.language).toBe(".sql");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Svelte diagnostics flag unclosed if block", () => {
  const result = getDiagnostics("component.svelte", "{#if true}\n");
  expect(result.language).toBe(".svelte");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Terraform diagnostics flag resource syntax", () => {
  const result = getDiagnostics("main.tf", "resource {}");
  expect(result.language).toBe(".tf");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Toml diagnostics flag double bracket", () => {
  const result = getDiagnostics("config.toml", "[[nested]]");
  expect(result.language).toBe(".toml");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Vue diagnostics flag export default", () => {
  const result = getDiagnostics("component.vue", "<script>");
  expect(result.language).toBe(".vue");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("Yaml diagnostics flag key structure", () => {
  const result = getDiagnostics("config.yml", "[[nested]]");
  expect(result.language).toBe(".yaml");
  expect(Array.isArray(result.diagnostics)).toBe(true);
  expect(result.diagnostics.length).toBeGreaterThanOrEqual(1);
});

test("LSP diagnostics route returns structured diagnostics per language", async () => {
  const app = makeApp();
  const response = await app.request(
    "/api/computers/owned/lsp/diagnostics?path=example.ts",
    { headers },
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    path: string;
    language: string | undefined;
    diagnostics: Diagnostic[];
    count: number;
  };
  expect(body.path).toBe("example.ts");
  expect(body.language).toBe(".ts");
  expect(Array.isArray(body.diagnostics)).toBe(true);
  expect(body.count).toBe(body.diagnostics.length);
});

test("LSP diagnostics route rejects missing path", async () => {
  const app = makeApp();
  const response = await app.request("/api/computers/owned/lsp/diagnostics", {
    headers,
  });
  expect(response.status).toBe(400);
});

test("LSP diagnostics route returns empty for unsupported language", async () => {
  const app = makeApp();
  const response = await app.request(
    "/api/computers/owned/lsp/diagnostics?path=Makefile",
    { headers },
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    path: string;
    language: string | undefined;
    diagnostics: Diagnostic[];
    count: number;
  };
  expect(body.language).toBeUndefined();
  expect(body.diagnostics).toEqual([]);
  expect(body.count).toBe(0);
});

test("LSP diagnostics route requires authentication", async () => {
  const app = makeApp();
  const response = await app.request(
    "/api/computers/owned/lsp/diagnostics?path=example.ts",
  );
  expect(response.status).toBe(401);
});

test("LSP diagnostics route 404s for unknown bots", async () => {
  const app = makeApp();
  const response = await app.request(
    "/api/computers/other/lsp/diagnostics?path=example.ts",
    { headers },
  );
  expect(response.status).toBe(404);
});

test("LSP languages route returns the actual inventory", async () => {
  const app = makeApp();
  const response = await app.request("/api/computers/owned/lsp/languages", {
    headers,
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    languages: string[];
    count: number;
  };
  expect(body.count).toBe(body.languages.length);
  // 24 registered languages: primary extensions only (jsx/ mjs/ cjs map to .js primary).
  const expected = [
    ".ts",
    ".js",
    ".py",
    ".go",
    ".rs",
    ".java",
    ".php",
    ".rb",
    ".astro",
    ".css",
    ".dockerfile",
    ".gopls",
    ".graphql",
    ".html",
    ".json",
    ".md",
    ".prisma",
    ".pyright",
    ".sql",
    ".svelte",
    ".tf",
    ".toml",
    ".vue",
    ".yaml",
  ];
  for (const lang of expected) {
    expect(body.languages).toContain(lang);
  }
  expect(body.count).toBe(24);
});

test("LSP languages route requires authentication", async () => {
  const app = makeApp();
  const response = await app.request("/api/computers/owned/lsp/languages");
  expect(response.status).toBe(401);
});

/* =========================================================================
 * Diagnostic shape validation
 * ========================================================================= */

test("every diagnostic carries severity, range, message, source, language", () => {
  const result = getDiagnostics("example.ts", "const x: any = 1;\nconst y = 2");
  for (const d of result.diagnostics) {
    expect(typeof d.severity).toBe("number");
    expect(d.severity).toBeGreaterThanOrEqual(1);
    expect(d.severity).toBeLessThanOrEqual(4);
    expect(typeof d.range.startLine).toBe("number");
    expect(typeof d.range.startColumn).toBe("number");
    expect(typeof d.range.endLine).toBe("number");
    expect(typeof d.range.endColumn).toBe("number");
    expect(typeof d.message).toBe("string");
    expect(d.message.length).toBeGreaterThan(0);
    expect(typeof d.source).toBe("string");
    expect(d.source.length).toBeGreaterThan(0);
    expect(typeof d.language).toBe("string");
    expect(d.language.length).toBeGreaterThan(0);
  }
});
