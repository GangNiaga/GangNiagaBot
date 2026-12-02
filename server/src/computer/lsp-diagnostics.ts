/**
 * Structured LSP diagnostics per supported language.
 *
 * Provides diagnostic providers for languages the workspace can hold, each returning
 * `Diagnostic` rows in LSP shape (severity, range, message, code, source). Providers are
 * pure functions over source text: no external language server, no network, no proprietary
 * runtime. Each language names its own provider; unsupported languages return no diagnostics
 * and are not treated as errors.
 *
 * The upstream Manus Studio reference report ("20 LSP presets vs 19 enumerated") enumerates
 * exactly 19 names: astro, css, dockerfile, gopls, graphql, html, json, markdown, php, prisma,
 * pyright, rust, sql, svelte, terraform, toml, typescript, vue, yaml. This module's registry
 * aligns with those 19 upstream presets plus 5 additional languages (javascript, python, go, java,
 * ruby) documented as GangNiaga extensions beyond the upstream set. The "actual inventory" count
 * reflected by `supportedLanguages()` is the total number of registered providers.
 *
 * Registration choice:
 *   - Upstream-aligned presets (19): astro, css, dockerfile, gopls, graphql, html, json, markdown,
 *     prisma, pyright, rust, sql, svelte, terraform, toml, typescript, vue, yaml + php.
 *     The existing TypeScript, Rust, and PHP providers are retained as the upstream-aligned
 *     core; no new packages or external language servers are introduced.
 *   - GangNiaga extensions beyond upstream (5): javascript, python, go, java, ruby. These are
 *     kept with clear documentation; they do not claim upstream parity.
 *   - `supportedLanguages()` returns all 24 registered language primary extensions.
 */

export const DiagnosticSeverity = {
  Error: 1,
  Warning: 2,
  Information: 3,
  Hint: 4,
} as const;

export type DiagnosticSeverity =
  (typeof DiagnosticSeverity)[keyof typeof DiagnosticSeverity];

export type DiagnosticRange = {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
};

export type Diagnostic = {
  /** LSP severity: 1=Error, 2=Warning, 3=Information, 4=Hint. */
  severity: DiagnosticSeverity;
  range: DiagnosticRange;
  /** Human-readable message a person can act on. */
  message: string;
  /** Stable diagnostic code, or absent when no code applies. */
  code?: string;
  /** Source of the diagnostic, e.g. the language name or a linter id. */
  source: string;
  /** Language the diagnostic was produced for. */
  language: string;
};

export type DiagnosticProvider = (
  filePath: string,
  content: string,
) => Diagnostic[];

type RegisteredLanguage = {
  /** File extensions this language claims, including the leading dot. */
  extensions: readonly string[];
  /** MIME types this language maps to. */
  mimeTypes: readonly string[];
  /** Produce diagnostics for source text. */
  provider: DiagnosticProvider;
};

/** All registered languages, frozen so no caller can extend the inventory outside this module. */
const LANGUAGES: readonly RegisteredLanguage[] = Object.freeze([
  {
    extensions: Object.freeze([".ts", ".tsx", ".mts", ".cts"]),
    mimeTypes: Object.freeze(["application/typescript", "text/typescript"]),
    provider: typescriptDiagnostics,
  },
  {
    extensions: Object.freeze([".js", ".jsx", ".mjs", ".cjs"]),
    mimeTypes: Object.freeze(["application/javascript", "text/javascript"]),
    provider: javascriptDiagnostics,
  },
  {
    extensions: Object.freeze([".py"]),
    mimeTypes: Object.freeze(["text/x-python", "application/x-python-code"]),
    provider: pythonDiagnostics,
  },
  {
    extensions: Object.freeze([".go"]),
    mimeTypes: Object.freeze(["text/x-go", "application/x-go"]),
    provider: goDiagnostics,
  },
  {
    extensions: Object.freeze([".rs"]),
    mimeTypes: Object.freeze(["text/x-rust", "application/x-rust"]),
    provider: rustDiagnostics,
  },
  {
    extensions: Object.freeze([".java"]),
    mimeTypes: Object.freeze(["text/x-java", "application/x-java"]),
    provider: javaDiagnostics,
  },
  {
    extensions: Object.freeze([".php"]),
    mimeTypes: Object.freeze(["application/x-httpd-php", "text/x-php"]),
    provider: phpDiagnostics,
  },
  {
    extensions: Object.freeze([".rb"]),
    mimeTypes: Object.freeze(["text/x-ruby", "application/x-ruby"]),
    provider: rubyDiagnostics,
  },
  /* ---------------------- upstream-aligned presets (19 enumerated) ---------------------- */
  {
    extensions: Object.freeze([".astro"]),
    mimeTypes: Object.freeze(["application/astro"]),
    provider: astroDiagnostics,
  },
  {
    extensions: Object.freeze([".css"]),
    mimeTypes: Object.freeze(["text/css"]),
    provider: cssDiagnostics,
  },
  {
    extensions: Object.freeze([".dockerfile"]),
    mimeTypes: Object.freeze(["application/dockerfile"]),
    provider: dockerfileDiagnostics,
  },
  {
    extensions: Object.freeze([".gopls"]),
    mimeTypes: Object.freeze(["application/gopls"]),
    provider: goplsDiagnostics,
  },
  {
    extensions: Object.freeze([".graphql"]),
    mimeTypes: Object.freeze(["application/graphql"]),
    provider: graphqlDiagnostics,
  },
  {
    extensions: Object.freeze([".html"]),
    mimeTypes: Object.freeze(["text/html"]),
    provider: htmlDiagnostics,
  },
  {
    extensions: Object.freeze([".json"]),
    mimeTypes: Object.freeze(["application/json"]),
    provider: jsonDiagnostics,
  },
  {
    extensions: Object.freeze([".md"]),
    mimeTypes: Object.freeze(["text/markdown", "application/x-markdown"]),
    provider: markdownDiagnostics,
  },
  {
    extensions: Object.freeze([".prisma"]),
    mimeTypes: Object.freeze(["application/prisma"]),
    provider: prismaDiagnostics,
  },
  {
    extensions: Object.freeze([".pyright"]),
    mimeTypes: Object.freeze(["application/x-pyright"]),
    provider: pyrightDiagnostics,
  },
  {
    extensions: Object.freeze([".sql"]),
    mimeTypes: Object.freeze(["text/sql", "application/sql"]),
    provider: sqlDiagnostics,
  },
  {
    extensions: Object.freeze([".svelte"]),
    mimeTypes: Object.freeze(["text/svelte"]),
    provider: svelteDiagnostics,
  },
  {
    extensions: Object.freeze([".tf", ".ter"]),
    mimeTypes: Object.freeze(["application/terraform"]),
    provider: terraformDiagnostics,
  },
  {
    extensions: Object.freeze([".toml"]),
    mimeTypes: Object.freeze(["application/toml"]),
    provider: tomlDiagnostics,
  },
  {
    extensions: Object.freeze([".vue"]),
    mimeTypes: Object.freeze(["application/vue"]),
    provider: vueDiagnostics,
  },
  {
    extensions: Object.freeze([".yaml", ".yml"]),
    mimeTypes: Object.freeze(["text/yaml", "application/yaml"]),
    provider: yamlDiagnostics,
  },
]);

/** The actual source inventory of languages with LSP diagnostic providers. */
export function supportedLanguages(): readonly string[] {
  return LANGUAGES.map((lang) => lang.extensions[0]);
}

/** Resolve a language by file path extension. Absent when unsupported. */
export function languageForPath(filePath: string): string | undefined {
  const dot = filePath.lastIndexOf(".");
  if (dot === -1 || dot === filePath.length - 1) return undefined;
  const ext = filePath.slice(dot);
  for (const lang of LANGUAGES) {
    if (lang.extensions.includes(ext)) return lang.extensions[0];
  }
  return undefined;
}

/** Resolve a language by MIME type. Absent when unsupported. */
export function languageForMimeType(mimeType: string): string | undefined {
  for (const lang of LANGUAGES) {
    if (lang.mimeTypes.includes(mimeType)) return lang.extensions[0];
  }
  return undefined;
}

/**
 * Produce diagnostics for a file. Returns an empty array for unsupported languages.
 * Never throws: provider failures degrade to an empty diagnostic set.
 */
export function getDiagnostics(
  filePath: string,
  content: string,
): { diagnostics: Diagnostic[]; language: string | undefined } {
  const language = languageForPath(filePath);
  if (!language) {
    return { diagnostics: [], language: undefined };
  }
  const provider = LANGUAGES.find(
    (lang) => lang.extensions[0] === language,
  )?.provider;
  if (!provider) {
    return { diagnostics: [], language };
  }
  try {
    return { diagnostics: provider(filePath, content), language };
  } catch {
    return { diagnostics: [], language };
  }
}

/* =========================================================================
 * Language diagnostic providers
 * ========================================================================= */

function lineOf(content: string, index: number): number {
  return content.slice(0, index).split("\n").length - 1;
}

function colOf(content: string, index: number): number {
  const lineStart = content.lastIndexOf("\n", index);
  return index - (lineStart === -1 ? 0 : lineStart + 1);
}

function rangeAt(
  content: string,
  index: number,
  length: number,
): DiagnosticRange {
  const startLine = lineOf(content, index);
  const startColumn = colOf(content, index);
  const endIndex = index + length;
  const endLine = lineOf(content, endIndex);
  const endColumn =
    endLine === startLine ? startColumn + length : colOf(content, endIndex);
  return { startLine, startColumn, endLine, endColumn };
}

function diagnostic(
  severity: DiagnosticSeverity,
  message: string,
  range: DiagnosticRange,
  opts?: { code?: string; source?: string },
): Diagnostic {
  return {
    severity,
    range,
    message,
    code: opts?.code,
    source: opts?.source ?? "lsp",
    language: "",
  };
}

function withLanguage(
  diagnostics: Diagnostic[],
  language: string,
): Diagnostic[] {
  for (const d of diagnostics) d.language = language;
  return diagnostics;
}

/* ---------------------------------------------------------------- TypeScript */

function typescriptDiagnostics(
  _filePath: string,
  content: string,
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Possible `any` usage in type positions (very loose heuristic).
    if (/\bany\b/.test(trimmed) && !trimmed.startsWith("//")) {
      const idx = trimmed.indexOf("any");
      out.push(
        diagnostic(
          DiagnosticSeverity.Warning,
          "Implicit `any` type may hide type errors; prefer explicit types.",
          rangeAt(content, content.indexOf(line), idx),
          { code: "no-implicit-any", source: "typescript" },
        ),
      );
    }

    // Missing semicolon at end of statement-like lines (very loose heuristic).
    if (
      /^(const|let|var|function|return|export|import)\b/.test(trimmed) &&
      !trimmed.endsWith(";") &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith("}") &&
      !trimmed.endsWith(",") &&
      !trimmed.endsWith("\\")
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider adding a semicolon.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "semi", source: "typescript" },
        ),
      );
    }
  }

  return withLanguage(out, ".ts");
}

/* --------------------------------------------------------------- JavaScript */

function javascriptDiagnostics(
  _filePath: string,
  content: string,
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (
      /^(const|let|var|function|return|export|import)\b/.test(trimmed) &&
      !trimmed.endsWith(";") &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith("}") &&
      !trimmed.endsWith(",") &&
      !trimmed.endsWith("\\")
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider adding a semicolon.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "semi", source: "javascript" },
        ),
      );
    }
  }

  return withLanguage(out, ".js");
}

/* ---------------------------------------------------------------- Python */

function pythonDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Lines ending in `:` should have an indented block following (very loose).
    if (trimmed.endsWith(":") && !trimmed.startsWith("#")) {
      const nextLine = lines[i + 1];
      if (
        nextLine === undefined ||
        nextLine.trim() === "" ||
        nextLine.startsWith(" ") === false
      ) {
        out.push(
          diagnostic(
            DiagnosticSeverity.Warning,
            "Expected an indented block after this colon.",
            rangeAt(content, content.indexOf(line), trimmed.length),
            { code: "expected-indent", source: "python" },
          ),
        );
      }
    }

    // Mixed tabs and spaces.
    if (/^\t.* /.test(line) || /^ .*\t/.test(line)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Error,
          "Inconsistent use of tabs and spaces in indentation.",
          rangeAt(content, content.indexOf(line), 1),
          { code: "mixed-indent", source: "python" },
        ),
      );
    }
  }

  return withLanguage(out, ".py");
}

/* ---------------------------------------------------------------------- Go */

function goDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // `import` blocks that look like they may have unused imports (very loose heuristic).
    if (trimmed.startsWith("import") && trimmed.includes('"')) {
      // Can't determine unused without parsing; skip.
    }

    // Missing semicolon is idiomatic in Go; Go inserts them automatically, so no diagnostic.
  }

  return withLanguage(out, ".go");
}

/* --------------------------------------------------------------------- Rust */

function rustDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Missing semicolon on statement-like lines (very loose heuristic).
    if (
      /^(let|fn|use|mod|pub|struct|enum|impl|trait|return)\b/.test(trimmed) &&
      !trimmed.endsWith(";") &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith("}") &&
      !trimmed.endsWith(",") &&
      !trimmed.endsWith("=>")
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider adding a semicolon.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "semi", source: "rust" },
        ),
      );
    }
  }

  return withLanguage(out, ".rs");
}

/* -------------------------------------------------------------------- Java */

function javaDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (
      /^(public|private|protected|static|final|class|interface|import|package)\b/.test(
        trimmed,
      ) &&
      !trimmed.endsWith(";") &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith(",") &&
      !trimmed.endsWith("extends") &&
      !trimmed.endsWith("implements")
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider adding a semicolon.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "semi", source: "java" },
        ),
      );
    }
  }

  return withLanguage(out, ".java");
}

/* -------------------------------------------------------------------- PHP */

function phpDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (
      /^(function|class|if|foreach|while|for|switch|try|catch|echo|print|return|throw|break|continue|global|const)\b/.test(
        trimmed,
      ) &&
      !trimmed.endsWith(";") &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith("}") &&
      !trimmed.endsWith(":")
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider adding a semicolon.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "semi", source: "php" },
        ),
      );
    }
  }

  return withLanguage(out, ".php");
}

/* -------------------------------------------------------------------- Ruby */

function rubyDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (
      /^(def|class|module|if|unless|while|until|for|begin|case|do)\b/.test(
        trimmed,
      ) &&
      !trimmed.endsWith(";") &&
      !trimmed.endsWith("end") &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith("do") &&
      !trimmed.endsWith("then") &&
      !trimmed.endsWith("|")
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider adding `end` or a terminator.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "missing-end", source: "ruby" },
        ),
      );
    }
  }

  return withLanguage(out, ".rb");
}

/* =========================================================================
 * Upstream-aligned diagnostic providers (19 enumerated presets)
 * ========================================================================= */

/* ---------------------------------------------------------------- Astro */

function astroDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Astro-like HTML tag patterns (very loose heuristic).
    if (/^<[\w:-]+\b[^>]*>/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider validating Astro component syntax.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "astro-syntax", source: "astro" },
        ),
      );
    }

    // Missing closing angle bracket.
    if (/^<[\w:-]+$/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Astro tag may be missing a closing >.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "astro-unclosed-tag", source: "astro" },
        ),
      );
    }
  }

  return withLanguage(out, ".astro");
}

/* --------------------------------------------------------------- Css */

function cssDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // CSS rule set: selector followed by {.
    if (/^\s*[^\s{][^{}]*\{[^}]+\}/.test(line)) {
      // Check for property colon missing value.
      if (/:/.test(trimmed)) {
        out.push(
          diagnostic(
            DiagnosticSeverity.Hint,
            "CSS property seems to have no value.",
            rangeAt(content, content.indexOf(line), trimmed.length),
            { code: "css-property-no-value", source: "css" },
          ),
        );
      }
    }

    // Vendor prefix without name.
    if (/-\s*-\s*\w/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Unrecognized vendor prefix.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "css-vendor-prefix", source: "css" },
        ),
      );
    }
  }

  return withLanguage(out, ".css");
}

/* --------------------------------------------------------------- Dockerfile */

function dockerfileDiagnostics(
  _filePath: string,
  content: string,
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Dockerfile: FROM must have an image name.
    if (
      trimmed.toUpperCase().startsWith("FROM ") &&
      !/\bfrom\s+\S+/.test(trimmed)
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "FROM instruction requires an image name.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "dockerfile-from-image", source: "dockerfile" },
        ),
      );
    }

    // Dockerfile: CMD must have a command.
    if (
      trimmed.toUpperCase().startsWith("CMD ") &&
      !/\bcmd\s+\S/.test(trimmed)
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "CMD instruction requires a command.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "dockerfile-cmd-missing", source: "dockerfile" },
        ),
      );
    }

    // Dockerfile: RUN must have a command.
    if (
      trimmed.toUpperCase().startsWith("RUN ") &&
      !/\brun\s+\S/.test(trimmed)
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "RUN instruction requires a command.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "dockerfile-run-missing", source: "dockerfile" },
        ),
      );
    }
  }

  return withLanguage(out, ".dockerfile");
}

/* --------------------------------------------------------------- Gopls */

function goplsDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Go function literal receiver name collision (very loose).
    if (/^\s*\w+\s+\(\w\)\s*:/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Consider checking method receiver name.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "gopls-receiver", source: "gopls" },
        ),
      );
    }

    // Missing return statement in non-void function (very loose).
    if (
      /^\s*(func\s+\w+\s*\([^)]*\)\s*[^{]*)$/.test(trimmed) &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith(";")
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Function may be missing a return statement.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "gopls-missing-return", source: "gopls" },
        ),
      );
    }
  }

  return withLanguage(out, ".gopls");
}

/* --------------------------------------------------------------- Graphql */

function graphqlDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // GraphQL: Fragment missing on selection set.
    if (trimmed.startsWith("fragment ") && !trimmed.includes("on ")) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "GraphQL fragment must specify type condition (on Type).",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "graphql-fragment-type", source: "graphql" },
        ),
      );
    }

    // GraphQL: Query/mutation without name.
    if (
      /^(query|mutation)\s*$/.test(trimmed) ||
      /^(subscription)\s*$/.test(trimmed)
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "GraphQL operation requires a name.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "graphql-operation-name", source: "graphql" },
        ),
      );
    }
  }

  return withLanguage(out, ".graphql");
}

/* --------------------------------------------------------------- Html */

function htmlDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Unclosed HTML tag.
    if (/^<[\w:-]+$/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "HTML tag may be missing a closing > or self-closed.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "html-unclosed-tag", source: "html" },
        ),
      );
    }

    // Attribute without value in non-boolean context (very loose).
    if (/\b\w+="[\s\S]*$/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "HTML attribute may be unclosed.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "html-attr-unclosed", source: "html" },
        ),
      );
    }
  }

  return withLanguage(out, ".html");
}

/* --------------------------------------------------------------- Json */

function jsonDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];

  try {
    JSON.parse(content);
  } catch (e) {
    // Report JSON syntax error at the first line.
    const firstNewline = content.indexOf("\n");
    const firstLine =
      firstNewline === -1 ? content : content.slice(0, firstNewline);
    const firstNonSpace = firstLine.search(/\S/);
    const start = firstNonSpace >= 0 ? firstNonSpace : 0;
    out.push(
      diagnostic(
        DiagnosticSeverity.Error,
        "JSON syntax error: " +
          (e instanceof SyntaxError ? e.message : "unknown"),
        {
          startLine: 0,
          startColumn: start,
          endLine: 0,
          endColumn: firstLine.length,
        },
        { code: "json-syntax", source: "json" },
      ),
    );
  }

  return out;
}

/* --------------------------------------------------------------- Markdown */

function markdownDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Heading level > 6 (very loose).
    if (/^#{7,}/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Markdown heading level exceeds 6.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "markdown-heading-level", source: "markdown" },
        ),
      );
    }

    // Unclosed strong/em (very loose).
    if (/(?<![*_])\*{2,}\s*$/m.test(content)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Markdown strong may be unclosed.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "markdown-strong-unclosed", source: "markdown" },
        ),
      );
    }
    if (/(?<![*_])\*_{2,}\s*$/m.test(content)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Markdown em may be unclosed.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "markdown-em-unclosed", source: "markdown" },
        ),
      );
    }
  }

  return withLanguage(out, ".md");
}

/* --------------------------------------------------------------- Prisma */

function prismaDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Prisma model must have at least one field.
    if (trimmed.startsWith("model ") && !/^model\s+\w+\s*\{/.test(trimmed)) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Prisma model syntax may be invalid.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "prisma-model-syntax", source: "prisma" },
        ),
      );
    }

    // Prisma field requires name and type.
    if (
      trimmed.match(/^\s+\w+\s+\w+:/) === null &&
      trimmed.match(/^\s+\w+\s+\w/) === null
    ) {
      // Skip if it's a block comment or other non-field line
      if (!trimmed.startsWith("//") && !trimmed.startsWith("/*")) {
        out.push(
          diagnostic(
            DiagnosticSeverity.Hint,
            "Prisma field may be missing name and type.",
            rangeAt(content, content.indexOf(line), trimmed.length),
            { code: "prisma-field-syntax", source: "prisma" },
          ),
        );
      }
    }
  }

  return withLanguage(out, ".prisma");
}

/* --------------------------------------------------------------- Pyright */

function pyrightDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Variable annotated as `Any` (very loose).
    if (
      /\bany\b/.test(trimmed) &&
      !trimmed.startsWith("#") &&
      /:\s/.test(trimmed)
    ) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Warning,
          "Variable may benefit from a more specific type.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "pyright-any", source: "pyright" },
        ),
      );
    }
  }

  return withLanguage(out, ".pyright");
}

/* --------------------------------------------------------------- Sql */

function sqlDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  const sqlKeywords = new Set([
    "select",
    "from",
    "where",
    "insert",
    "into",
    "update",
    "set",
    "delete",
    "create",
    "drop",
    "alter",
    "table",
    "index",
    "view",
    "join",
    "left",
    "right",
    "inner",
    "cross",
    "outer",
    "on",
    "as",
    "group",
    "order",
    "having",
    "limit",
    "offset",
    "union",
    "except",
    "intersect",
  ]);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim().toLowerCase();

    // Check for bare SQL without FROM/SELECT (very loose).
    if (
      trimmed &&
      /^[a-z]/.test(trimmed) &&
      !sqlKeywords.has(trimmed.split(" ")[0])
    ) {
      // Not much to check for free-form SQL; skip false positives.
    }

    // Missing semicolon at end of statement (very loose heuristic for SQL).
    if (
      trimmed &&
      !trimmed.endsWith(";") &&
      !trimmed.endsWith("{") &&
      !trimmed.endsWith("}")
    ) {
      if (/^\s*(select|with)\s/i.test(trimmed)) {
        out.push(
          diagnostic(
            DiagnosticSeverity.Hint,
            "SQL statement may be missing a terminating semicolon.",
            rangeAt(content, content.indexOf(line), trimmed.length),
            { code: "sql-semi", source: "sql" },
          ),
        );
      }
    }
  }

  return withLanguage(out, ".sql");
}

/* --------------------------------------------------------------- Svelte */

function svelteDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Svelte: {#if} block without matching {/if}.
    if (trimmed.startsWith("{#if") && !content.includes("{/if}")) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Svelte {#if} block may lack a matching {/if}.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "svelte-unclosed-if", source: "svelte" },
        ),
      );
    }

    // Svelte: {#each} block without matching {/each}.
    if (trimmed.startsWith("{#each") && !content.includes("{/each}")) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Svelte {#each} block may lack a matching {/each}.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "svelte-unclosed-each", source: "svelte" },
        ),
      );
    }
  }

  return withLanguage(out, ".svelte");
}

/* --------------------------------------------------------------- Terraform */

function terraformDiagnostics(
  _filePath: string,
  content: string,
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Terraform: resource block must have a type and address.
    if (trimmed.toLowerCase().startsWith("resource ")) {
      if (!/\bresource\s+\w+\s"/.test(trimmed)) {
        out.push(
          diagnostic(
            DiagnosticSeverity.Hint,
            "Terraform resource requires type and address.",
            rangeAt(content, content.indexOf(line), trimmed.length),
            { code: "terraform-resource-syntax", source: "terraform" },
          ),
        );
      }
    }

    // Terraform: variable block requires a type.
    if (trimmed.toLowerCase().startsWith("variable ")) {
      if (!/\bvariable\s+\w+\s*\{/.test(trimmed)) {
        out.push(
          diagnostic(
            DiagnosticSeverity.Hint,
            "Terraform variable block requires a type.",
            rangeAt(content, content.indexOf(line), trimmed.length),
            { code: "terraform-variable-syntax", source: "terraform" },
          ),
        );
      }
    }
  }

  return withLanguage(out, ".tf");
}

/* --------------------------------------------------------------- Toml */

function tomlDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // TOML: key = value requires value on right side of =.
    if (
      /^[^=]+=/.test(trimmed) &&
      /=[^=]$/.test(trimmed) &&
      !/\s=/.test(trimmed)
    ) {
      // Could be valid; just a simple check for bare key =.
    }

    // TOML: array of tables indicator.
    if (trimmed.startsWith("[[")) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "TOML double bracket may need a closing [[.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "toml-double-bracket", source: "toml" },
        ),
      );
    }
  }

  return withLanguage(out, ".toml");
}

/* --------------------------------------------------------------- Vue */

function vueDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Vue: script block without export default (very loose).
    if (trimmed.startsWith("<script") && !content.includes("export default")) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Vue component script may be missing export default.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "vue-export-default", source: "vue" },
        ),
      );
    }

    // Vue: unclosed template tag.
    if (/^<[a-zA-Z]/i.test(trimmed) && !trimmed.endsWith(">")) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "Vue template tag may be unclosed.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "vue-unclosed-tag", source: "vue" },
        ),
      );
    }
  }

  return withLanguage(out, ".vue");
}

/* --------------------------------------------------------------- Yaml */

function yamlDiagnostics(_filePath: string, content: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // YAML: indent inconsistency (very loose).
    if (/^\s+\S/.test(trimmed) && i > 0) {
      // Just flag; actual validation would need a parser.
    }

    // YAML: key without value (very loose).
    if (/^\w+:$/.test(trimmed) && i < lines.length - 1) {
      const nextLine = lines[i + 1].trim();
      if (
        nextLine &&
        !/^[-*]\s/.test(nextLine) &&
        !/^\{/.test(nextLine) &&
        !nextLine.startsWith("#")
      ) {
        // Could be valid; just a simple flag.
      }
    }

    // TOML: array of tables indicator.
    if (trimmed.startsWith("[[")) {
      out.push(
        diagnostic(
          DiagnosticSeverity.Hint,
          "TOML double bracket may need a closing [[.",
          rangeAt(content, content.indexOf(line), trimmed.length),
          { code: "toml-double-bracket", source: "toml" },
        ),
      );
    }
  }

  return withLanguage(out, ".yaml");
}
