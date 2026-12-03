import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const RENDER_JOB_KIND = "media.render";
export const MAX_HTML_BYTES = 256 * 1024;
export const MAX_PDF_PAGES = 100;

export class RenderRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RenderRefusedError";
  }
}

export class RenderUnavailableError extends RenderRefusedError {
  constructor(message: string) {
    super(message);
    this.name = "RenderUnavailableError";
  }
}

export type RenderFormat = "pdf" | "png";

export type RenderDocumentInput = {
  html: string;
  format: RenderFormat;
  artifactId?: string;
};

export type RenderDocumentResult = {
  kind: typeof RENDER_JOB_KIND;
  format: RenderFormat;
  mimeType: string;
  byteLength: number;
  digest: string;
  artifactId: string;
  path: string;
};

export type DocumentRenderer = (input: {
  html: string;
  format: RenderFormat;
}) => Promise<Buffer>;

function defaultArtifactsDir(): string {
  return join(tmpdir(), "openbot-render-artifacts");
}

function artifactPath(
  dir: string,
  artifactId: string,
  format: RenderFormat,
): string {
  return join(dir, `${artifactId}.${format === "pdf" ? "pdf" : "png"}`);
}

export function defaultDocumentRenderer(): DocumentRenderer {
  return async ({ html, format }) => {
    let browser:
      | Awaited<
          ReturnType<typeof import("playwright-core")["chromium"]["launch"]>
        >
      | undefined;
    try {
      const pw = await import("playwright-core");
      browser = await pw.chromium.launch({
        args: [
          "--no-sandbox",
          "--disable-dev-shm-usage",
          "--disable-setuid-sandbox",
        ],
      });
      const page = await browser.newPage();
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (!url.startsWith("data:")) {
          return route.abort();
        }
        return route.continue();
      });
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      const buffer: Buffer =
        format === "pdf"
          ? await page.pdf({ printBackground: true })
          : await page.screenshot({ fullPage: true });
      return buffer;
    } catch (error) {
      throw new RenderUnavailableError(
        `Document rendering is unavailable: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      await browser?.close().catch(() => undefined);
    }
  };
}

export async function renderDocument(
  input: RenderDocumentInput,
  renderer: DocumentRenderer = defaultDocumentRenderer(),
): Promise<RenderDocumentResult> {
  const html = typeof input.html === "string" ? input.html : "";
  const source = html.trim();
  if (!source) {
    throw new RenderRefusedError("Document render requires non-empty HTML.");
  }
  const sourceBytes = Buffer.byteLength(source, "utf8");
  if (sourceBytes > MAX_HTML_BYTES) {
    throw new RenderRefusedError(
      `Document source exceeds ${Math.trunc(MAX_HTML_BYTES / 1024)} KiB worker limit.`,
    );
  }
  if (input.format !== "pdf" && input.format !== "png") {
    throw new RenderRefusedError(
      `Unsupported render format "${String(input.format)}". Use "pdf" or "png".`,
    );
  }
  const format: RenderFormat = input.format;

  const buffer = await renderer({ html: source, format });
  if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
    throw new RenderRefusedError("Renderer returned an empty document.");
  }

  const digest = createHash("sha256").update(buffer).digest("hex");
  const artifactId =
    input.artifactId ??
    createHash("sha256")
      .update(`${digest}:${buffer.byteLength}`)
      .digest("hex")
      .slice(0, 24);
  const dir = defaultArtifactsDir();
  await mkdir(dir, { recursive: true });
  const path = artifactPath(dir, artifactId, format);
  await writeFile(path, buffer);

  return {
    kind: RENDER_JOB_KIND,
    format,
    mimeType: format === "pdf" ? "application/pdf" : "image/png",
    byteLength: buffer.byteLength,
    digest,
    artifactId,
    path,
  };
}
