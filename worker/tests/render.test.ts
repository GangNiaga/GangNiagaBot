import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  type DocumentRenderer,
  defaultDocumentRenderer,
  MAX_HTML_BYTES,
  RENDER_JOB_KIND,
  type RenderFormat,
  RenderRefusedError,
  RenderUnavailableError,
  renderDocument,
} from "../src/render";

const html = "<h1>Hello</h1><p>Document render.</p>";

function fakeRenderer(output: Buffer): DocumentRenderer {
  return async () => output;
}

describe("renderDocument", () => {
  afterEach(() => {
    // no-op hook kept for symmetry with other worker suites
  });

  test("refuses empty HTML", async () => {
    await expect(renderDocument({ html: "", format: "pdf" })).rejects.toThrow(
      RenderRefusedError,
    );
  });

  test("refuses whitespace-only HTML", async () => {
    await expect(
      renderDocument({ html: "   \n   ", format: "pdf" }),
    ).rejects.toThrow(RenderRefusedError);
  });

  test("refuses HTML above the worker byte limit", async () => {
    const tooBig = "x".repeat(MAX_HTML_BYTES + 1);
    await expect(
      renderDocument({ html: tooBig, format: "pdf" }),
    ).rejects.toThrow(RenderRefusedError);
  });

  test("refuses an unsupported render format", async () => {
    await expect(
      renderDocument({ html, format: "svg" as unknown as RenderFormat }),
    ).rejects.toThrow(RenderRefusedError);
  });

  test("passes trimmed HTML and the chosen format to the renderer", async () => {
    let received: { html: string; format: string } | undefined;
    const renderer: DocumentRenderer = async (input) => {
      received = input;
      return Buffer.from("rendered-bytes");
    };
    const result = await renderDocument(
      { html: "  <p>x</p>  ", format: "png" },
      renderer,
    );
    expect(received).toEqual({ html: "<p>x</p>", format: "png" });
    expect(result.kind).toBe(RENDER_JOB_KIND);
    expect(result.format).toBe("png");
    expect(result.mimeType).toBe("image/png");
    expect(result.byteLength).toBe(14);
    expect(typeof result.digest).toBe("string");
    expect(result.digest.length).toBe(64);
    expect(typeof result.artifactId).toBe("string");
    expect(typeof result.path).toBe("string");
    expect(result.path.endsWith(`${result.artifactId}.png`)).toBe(true);
  });

  test("pdf render reports pdf mime type and byte length", async () => {
    const bytes = Buffer.from("pdf-content");
    const result = await renderDocument(
      { html, format: "pdf", artifactId: "fixed-artifact" },
      fakeRenderer(bytes),
    );
    expect(result.artifactId).toBe("fixed-artifact");
    expect(result.format).toBe("pdf");
    expect(result.mimeType).toBe("application/pdf");
    expect(result.byteLength).toBe(bytes.byteLength);
    expect(result.digest).toBe(
      createHash("sha256").update(bytes).digest("hex"),
    );
    expect(result.path.endsWith("fixed-artifact.pdf")).toBe(true);
  });

  test("persists the artifact to disk and the stored bytes match the digest", async () => {
    const bytes = Buffer.from("artifact-content");
    const result = await renderDocument(
      { html, format: "png", artifactId: "stored-artifact" },
      fakeRenderer(bytes),
    );
    const stored = await readFile(result.path);
    expect(stored).toEqual(bytes);
    expect(createHash("sha256").update(stored).digest("hex")).toBe(
      result.digest,
    );
  });

  test("a derived artifact id is deterministic for identical output", async () => {
    const bytes = Buffer.from("deterministic-output");
    const first = await renderDocument(
      { html, format: "png" },
      fakeRenderer(bytes),
    );
    const second = await renderDocument(
      { html, format: "png" },
      fakeRenderer(bytes),
    );
    expect(first.artifactId).toBe(second.artifactId);
    expect(first.digest).toBe(second.digest);
  });

  test("default renderer either renders or reports unavailable", async () => {
    const renderer = defaultDocumentRenderer();
    let outcome:
      | { kind: "rendered"; bytes: number }
      | { kind: "unavailable"; error: unknown };
    try {
      const buffer = await renderer({ html, format: "pdf" });
      outcome = { kind: "rendered", bytes: buffer.byteLength };
    } catch (error) {
      outcome = { kind: "unavailable", error };
    }
    if (outcome.kind === "rendered") {
      expect(outcome.bytes).toBeGreaterThan(0);
    } else {
      expect(outcome.error).toBeInstanceOf(RenderUnavailableError);
    }
  });

  test("a renderer that reports unavailable propagates RenderUnavailableError", async () => {
    const renderer: DocumentRenderer = async () => {
      throw new RenderUnavailableError(
        "Chromium is not installed on this host.",
      );
    };
    await expect(
      renderDocument({ html, format: "pdf" }, renderer),
    ).rejects.toThrow(RenderUnavailableError);
  });

  test("refuses an empty renderer result", async () => {
    const renderer: DocumentRenderer = async () => Buffer.alloc(0);
    await expect(
      renderDocument({ html, format: "pdf" }, renderer),
    ).rejects.toThrow(RenderRefusedError);
  });
});
