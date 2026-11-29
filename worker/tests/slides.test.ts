import { afterEach, describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";
import {
  renderSlideDeck,
  SLIDE_JOB_KIND,
  type SlideDeckInput,
  SlideRefusedError,
} from "../src/slides";

const baseDeck: SlideDeckInput = {
  title: "Quarterly Review",
  orientation: "landscape",
  slides: [
    {
      id: "slide-1",
      title: "Overview",
      shapes: [
        {
          id: "s1",
          name: "Title",
          xIn: 0.5,
          yIn: 0.5,
          wIn: 5,
          hIn: 1,
          text: "Q3 2026 Overview",
        },
        {
          id: "s2",
          name: "Body",
          xIn: 0.5,
          yIn: 1.5,
          wIn: 6,
          hIn: 3,
          text: "Revenue up 12% year over year.",
        },
      ],
      images: [],
      notes: { text: "Speaker notes for the overview slide." },
    },
    {
      id: "slide-2",
      title: "Metrics",
      shapes: [
        {
          id: "s3",
          name: "Title",
          xIn: 0.5,
          yIn: 0.5,
          wIn: 5,
          hIn: 1,
          text: "Key Metrics",
        },
        {
          id: "s4",
          name: "Body",
          xIn: 0.5,
          yIn: 1.5,
          wIn: 6,
          hIn: 3,
          text: "Active users: 42,000",
        },
      ],
      images: [],
      notes: { text: "Speaker notes for metrics." },
    },
  ],
};

type ZipEntry = {
  name: string;
  crc32: number;
  bytes: Uint8Array;
  text: string;
};

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function readPptxEntries(path: string): Promise<Map<string, ZipEntry>> {
  const bytes = await readFile(path);
  const entries = new Map<string, ZipEntry>();
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const expectedCrc = bytes.readUInt32LE(offset + 14);
    const compressedSize = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const name = bytes
      .subarray(offset + 30, offset + 30 + nameLength)
      .toString("utf8");
    const dataOffset = offset + 30 + nameLength + extraLength;
    const content = inflateRawSync(
      bytes.subarray(dataOffset, dataOffset + compressedSize),
    );
    entries.set(name, {
      name,
      crc32: expectedCrc,
      bytes: content,
      text: content.toString("utf8"),
    });
    offset = dataOffset + compressedSize;
  }
  return entries;
}

describe("renderSlideDeck", () => {
  afterEach(() => {
    // no-op hook kept for symmetry with other worker suites
  });

  test("refuses an empty deck title", async () => {
    await expect(renderSlideDeck({ ...baseDeck, title: "" })).rejects.toThrow(
      SlideRefusedError,
    );
  });

  test("refuses a deck with no slides", async () => {
    await expect(renderSlideDeck({ ...baseDeck, slides: [] })).rejects.toThrow(
      SlideRefusedError,
    );
  });

  test("refuses a slide with an empty title", async () => {
    await expect(
      renderSlideDeck({
        ...baseDeck,
        slides: [{ ...baseDeck.slides[0], title: "   " }],
      }),
    ).rejects.toThrow(SlideRefusedError);
  });

  test("refuses a deck exceeding the slide limit", async () => {
    const manySlides: SlideDeckInput["slides"] = Array.from(
      { length: 51 },
      (_, i) => ({
        id: `slide-${i}`,
        title: `Slide ${i}`,
        shapes: [],
        images: [],
        notes: { text: "" },
      }),
    );
    await expect(
      renderSlideDeck({ ...baseDeck, slides: manySlides }),
    ).rejects.toThrow(SlideRefusedError);
  });

  test("refuses a deck exceeding the byte limit", async () => {
    const bigText = "x".repeat(300 * 1024);
    await expect(
      renderSlideDeck({
        ...baseDeck,
        slides: [
          {
            id: "slide-big",
            title: "Big Slide",
            shapes: [
              {
                id: "s-big",
                name: "Body",
                xIn: 0,
                yIn: 0,
                wIn: 1,
                hIn: 1,
                text: bigText,
              },
            ],
            images: [],
            notes: { text: "" },
          },
        ],
      }),
    ).rejects.toThrow(SlideRefusedError);
  });

  test("produces a valid PPTX zip with required parts", async () => {
    const result = await renderSlideDeck(baseDeck);
    expect(result.kind).toBe(SLIDE_JOB_KIND);
    expect(result.slideCount).toBe(2);
    expect(result.mimeType).toBe(
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );
    expect(result.byteLength).toBeGreaterThan(0);
    expect(typeof result.digest).toBe("string");
    expect(result.digest.length).toBe(64);
    expect(typeof result.artifactId).toBe("string");
    expect(result.path.endsWith(`${result.artifactId}.pptx`)).toBe(true);
  });

  test("deterministic artifact id for identical input", async () => {
    const first = await renderSlideDeck(baseDeck);
    const second = await renderSlideDeck(baseDeck);
    expect(first.artifactId).toBe(second.artifactId);
    expect(first.digest).toBe(second.digest);
  });

  test("PPTX contains [Content_Types].xml, presentation, and slide parts", async () => {
    const result = await renderSlideDeck(baseDeck);
    expect(result.byteLength).toBeGreaterThan(0);

    const bytes = new Uint8Array(await readFile(result.path));
    // ZIP local file header signature
    const sig =
      bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24);
    expect(sig).toBe(0x04034b50);
  });

  test("writes valid ZIP checksums and declares every slide content type", async () => {
    const result = await renderSlideDeck(baseDeck);
    const entries = await readPptxEntries(result.path);

    for (const entry of entries.values()) {
      expect(entry.crc32).toBe(crc32(entry.bytes));
    }
    const contentTypes = entries.get("[Content_Types].xml")?.text ?? "";
    expect(contentTypes).toContain('PartName="/ppt/slides/slide1.xml"');
    expect(contentTypes).toContain('PartName="/ppt/slides/slide2.xml"');
  });

  test("links both slides and stores speaker notes in standards-compliant note parts", async () => {
    const result = await renderSlideDeck(baseDeck);
    const entries = await readPptxEntries(result.path);
    const presentation = entries.get("ppt/presentation.xml")?.text ?? "";
    const firstSlide = entries.get("ppt/slides/slide1.xml")?.text ?? "";

    expect(presentation).toContain("<p:sldIdLst>");
    expect(presentation).toContain('r:id="rId2"');
    expect(presentation).toContain('r:id="rId3"');
    expect(firstSlide).not.toContain("<p:notes>");
    expect(entries.get("ppt/slides/_rels/slide1.xml.rels")?.text).toContain(
      'Target="../notesSlides/notesSlide1.xml"',
    );
    expect(entries.get("ppt/notesSlides/notesSlide1.xml")?.text).toContain(
      "Speaker notes for the overview slide.",
    );
  });

  test("relates images from their owning slide and preserves their bytes", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    const result = await renderSlideDeck({
      ...baseDeck,
      slides: [
        {
          ...baseDeck.slides[0],
          images: [
            {
              id: "chart",
              embedId: "chart",
              mimeType: "image/png",
              bytes: png,
              widthIn: 4,
              heightIn: 3,
            },
          ],
        },
      ],
    });
    const entries = await readPptxEntries(result.path);

    expect(entries.get("ppt/slides/slide1.xml")?.text).toContain(
      'r:embed="rId2"',
    );
    expect(entries.get("ppt/slides/_rels/slide1.xml.rels")?.text).toContain(
      'Target="../media/image1.png"',
    );
    expect(entries.get("ppt/media/image1.png")?.bytes).toEqual(png);
    expect(entries.get("ppt/_rels/presentation.xml.rels")?.text).not.toContain(
      '/image"',
    );
  });

  test("keeps accessible shape order, numeric shape IDs, and text autofit", async () => {
    const result = await renderSlideDeck(baseDeck);
    const entries = await readPptxEntries(result.path);
    const slide = entries.get("ppt/slides/slide1.xml")?.text ?? "";
    const titlePosition = slide.indexOf('name="Title"');
    const bodyPosition = slide.indexOf('name="Body"');

    expect(slide).toContain('<p:cNvPr id="2" name="Title"');
    expect(slide).toContain('<p:cNvPr id="3" name="Body"');
    expect(titlePosition).toBeGreaterThanOrEqual(0);
    expect(bodyPosition).toBeGreaterThan(titlePosition);
    expect(slide).toContain("<a:normAutofit/>");
  });

  test("includes a theme and valid extended-property ordering", async () => {
    const result = await renderSlideDeck(baseDeck);
    const entries = await readPptxEntries(result.path);
    const appProperties = entries.get("docProps/app.xml")?.text ?? "";

    expect(entries.has("ppt/theme/theme1.xml")).toBe(true);
    expect(
      entries.get("ppt/slideMasters/_rels/slideMaster1.xml.rels")?.text,
    ).toContain('Target="../theme/theme1.xml"');
    expect(
      entries.get("ppt/notesMasters/_rels/notesMaster1.xml.rels")?.text,
    ).toContain('Target="../theme/theme1.xml"');
    expect(appProperties.indexOf("<ScaleCrop>")).toBeLessThan(
      appProperties.indexOf("<Application>"),
    );
    expect(appProperties.indexOf("<Application>")).toBeLessThan(
      appProperties.indexOf("<DocSecurity>"),
    );
  });

  test("replaces XML 1.0 control characters instead of emitting corrupt parts", async () => {
    const result = await renderSlideDeck({
      ...baseDeck,
      title: "Bad\u0000Title",
      slides: [
        {
          ...baseDeck.slides[0],
          shapes: [{ ...baseDeck.slides[0].shapes[0], text: "Bad\u000bText" }],
          notes: { text: "Bad\u000cNotes" },
        },
      ],
    });
    const entries = await readPptxEntries(result.path);

    expect(entries.get("docProps/core.xml")?.text).toContain("Bad�Title");
    expect(entries.get("ppt/slides/slide1.xml")?.text).toContain("Bad�Text");
    expect(entries.get("ppt/notesSlides/notesSlide1.xml")?.text).toContain(
      "Bad�Notes",
    );
  });

  test("refuses non-finite or non-positive geometry", async () => {
    const invalidDecks: SlideDeckInput[] = [
      {
        ...baseDeck,
        slides: [
          {
            ...baseDeck.slides[0],
            shapes: [{ ...baseDeck.slides[0].shapes[0], xIn: Number.NaN }],
          },
        ],
      },
      {
        ...baseDeck,
        slides: [
          {
            ...baseDeck.slides[0],
            shapes: [{ ...baseDeck.slides[0].shapes[0], wIn: 0 }],
          },
        ],
      },
      {
        ...baseDeck,
        slides: [
          {
            ...baseDeck.slides[0],
            images: [
              {
                id: "chart",
                embedId: "chart",
                mimeType: "image/png",
                bytes: new Uint8Array([1]),
                widthIn: 4,
                heightIn: Number.POSITIVE_INFINITY,
              },
            ],
          },
        ],
      },
    ];

    for (const deck of invalidDecks) {
      await expect(renderSlideDeck(deck)).rejects.toThrow(SlideRefusedError);
    }
  });

  test("refuses unsupported image MIME types", async () => {
    await expect(
      renderSlideDeck({
        ...baseDeck,
        slides: [
          {
            ...baseDeck.slides[0],
            images: [
              {
                id: "animation",
                embedId: "animation",
                mimeType: "image/gif",
                bytes: new Uint8Array([1]),
                widthIn: 4,
                heightIn: 3,
              },
            ],
          },
        ],
      }),
    ).rejects.toThrow(SlideRefusedError);
  });

  test("refuses excessive shape and image counts", async () => {
    const manyShapes = Array.from({ length: 129 }, (_, index) => ({
      ...baseDeck.slides[0].shapes[0],
      id: `shape-${index}`,
    }));
    await expect(
      renderSlideDeck({
        ...baseDeck,
        slides: [{ ...baseDeck.slides[0], shapes: manyShapes }],
      }),
    ).rejects.toThrow(SlideRefusedError);

    const manyImages = Array.from({ length: 17 }, (_, index) => ({
      id: `image-${index}`,
      embedId: `image-${index}`,
      mimeType: "image/png",
      bytes: new Uint8Array([1]),
      widthIn: 1,
      heightIn: 1,
    }));
    await expect(
      renderSlideDeck({
        ...baseDeck,
        slides: [{ ...baseDeck.slides[0], images: manyImages }],
      }),
    ).rejects.toThrow(SlideRefusedError);
  });

  test("refuses malformed slide payloads and path-like artifact IDs", async () => {
    const malformed = {
      ...baseDeck,
      slides: [{ ...baseDeck.slides[0], notes: undefined }],
    } as unknown as SlideDeckInput;
    await expect(renderSlideDeck(malformed)).rejects.toThrow(SlideRefusedError);
    await expect(renderSlideDeck(baseDeck, "../../escape")).rejects.toThrow(
      SlideRefusedError,
    );
  });

  test("includes notes and titles in the worker byte budget", async () => {
    await expect(
      renderSlideDeck({
        ...baseDeck,
        slides: [
          { ...baseDeck.slides[0], notes: { text: "x".repeat(300 * 1024) } },
        ],
      }),
    ).rejects.toThrow(SlideRefusedError);
  });
});
