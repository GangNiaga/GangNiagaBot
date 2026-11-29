import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";

export const SLIDE_JOB_KIND = "slides.render";

export const SLIDE_MAX_BYTES = 256 * 1024;
export const SLIDE_MAX_SLIDES = 50;
export const SLIDE_MAX_SHAPES_PER_SLIDE = 128;
export const SLIDE_MAX_IMAGES_PER_SLIDE = 16;
const SLIDE_MAX_COORDINATE_IN = 100;

export class SlideRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlideRefusedError";
  }
}

export type SlideOrientation = "landscape" | "portrait";

export type SlideImage = {
  id: string;
  embedId: string;
  mimeType: string;
  bytes: Uint8Array;
  widthIn: number;
  heightIn: number;
};

export type SlideNotes = {
  text: string;
};

export type SlideShape = {
  id: string;
  name: string;
  xIn: number;
  yIn: number;
  wIn: number;
  hIn: number;
  text?: string;
};

export type Slide = {
  id: string;
  title: string;
  shapes: SlideShape[];
  images: SlideImage[];
  notes: SlideNotes;
};

export type SlideDeckInput = {
  title: string;
  orientation?: SlideOrientation;
  slides: Slide[];
};

export type SlideDeckResult = {
  kind: typeof SLIDE_JOB_KIND;
  slideCount: number;
  mimeType: string;
  byteLength: number;
  digest: string;
  artifactId: string;
  path: string;
};

type ZipEntry = {
  name: string;
  data: Uint8Array;
};

function escapeXml(text: string): string {
  const sanitized = Array.from(text, (character) => {
    const code = character.charCodeAt(0);
    return code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31)
      ? "�"
      : character;
  }).join("");
  return sanitized
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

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

function zipEntryLocalHeader(
  name: string,
  compressedSize: number,
  uncompressedSize: number,
  checksum: number,
): Buffer {
  const nameBuf = Buffer.from(name, "utf8");
  const header = Buffer.alloc(30 + nameBuf.length);
  header.writeUInt32LE(0x04034b50, 0); // signature
  header.writeUInt16LE(20, 4); // version needed
  header.writeUInt16LE(0, 6); // general purpose bit flag
  header.writeUInt16LE(8, 8); // compression method = deflate
  header.writeUInt16LE(0, 10); // mod time: deterministic midnight
  header.writeUInt16LE(0x0021, 12); // mod date: 1980-01-01
  header.writeUInt32LE(checksum, 14);
  header.writeUInt32LE(compressedSize, 18);
  header.writeUInt32LE(uncompressedSize, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  header.writeUInt16LE(0, 28); // extra field length
  nameBuf.copy(header, 30);
  return header;
}

function zipCentralDirectoryEntry(
  name: string,
  compressedSize: number,
  uncompressedSize: number,
  localHeaderOffset: number,
  checksum: number,
): Buffer {
  const nameBuf = Buffer.from(name, "utf8");
  const header = Buffer.alloc(46 + nameBuf.length);
  header.writeUInt32LE(0x02014b50, 0); // signature
  header.writeUInt16LE(20, 4); // version made by
  header.writeUInt16LE(20, 6); // version needed
  header.writeUInt16LE(0, 8); // general purpose bit flag
  header.writeUInt16LE(8, 10); // compression method = deflate
  header.writeUInt16LE(0, 12); // mod time: deterministic midnight
  header.writeUInt16LE(0x0021, 14); // mod date: 1980-01-01
  header.writeUInt32LE(checksum, 16);
  header.writeUInt32LE(compressedSize, 20);
  header.writeUInt32LE(uncompressedSize, 24);
  header.writeUInt16LE(nameBuf.length, 28);
  header.writeUInt16LE(0, 30); // extra field length
  header.writeUInt16LE(0, 32); // file comment length
  header.writeUInt16LE(0, 34); // disk number start
  header.writeUInt16LE(0, 36); // internal file attributes
  header.writeUInt32LE(0, 38); // external file attributes
  header.writeUInt32LE(localHeaderOffset, 42);
  nameBuf.copy(header, 46);
  return header;
}

function zipEndOfCentralDirectory(
  count: number,
  size: number,
  offset: number,
): Buffer {
  const buf = Buffer.alloc(22);
  buf.writeUInt32LE(0x06054b50, 0); // signature
  buf.writeUInt16LE(0, 4); // disk number
  buf.writeUInt16LE(0, 6); // disk with central directory
  buf.writeUInt16LE(count, 8); // entries on this disk
  buf.writeUInt16LE(count, 10); // total entries
  buf.writeUInt32LE(size, 12); // size of central directory
  buf.writeUInt32LE(offset, 16); // offset of central directory
  buf.writeUInt16LE(0, 20); // comment length
  return buf;
}

function buildZip(entries: ZipEntry[]): Buffer {
  let offset = 0;
  const localBuffers: Buffer[] = [];
  const centralBuffers: Buffer[] = [];

  for (const entry of entries) {
    const compressed = deflateRawSync(entry.data);
    const checksum = crc32(entry.data);
    const local = zipEntryLocalHeader(
      entry.name,
      compressed.length,
      entry.data.length,
      checksum,
    );
    localBuffers.push(local);
    localBuffers.push(Buffer.from(compressed));
    offset += local.length + compressed.length;

    centralBuffers.push(
      zipCentralDirectoryEntry(
        entry.name,
        compressed.length,
        entry.data.length,
        offset - local.length - compressed.length,
        checksum,
      ),
    );
  }

  const centralDir = Buffer.concat(centralBuffers);
  const eocd = zipEndOfCentralDirectory(
    entries.length,
    centralDir.length,
    offset,
  );

  return Buffer.concat([...localBuffers, centralDir, eocd]);
}

function contentTypesXml(deck: SlideDeckInput): string {
  const overrides = deck.slides.flatMap((_slide, index) => [
    `  <Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    `  <Override PartName="/ppt/notesSlides/notesSlide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`,
  ]);
  const extensions = new Set(
    deck.slides.flatMap((slide) =>
      slide.images.map((image) =>
        image.mimeType === "image/jpeg" ? "jpeg" : "png",
      ),
    ),
  );
  const imageDefaults = [...extensions].map(
    (extension) =>
      `  <Default Extension="${extension}" ContentType="image/${extension}"/>`,
  );

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
${imageDefaults.join("\n")}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
${overrides.join("\n")}
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
}

function relsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
}

function presentationRelsXml(slideCount: number): string {
  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`,
    `  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
  ];

  for (let index = 0; index < slideCount; index++) {
    parts.push(
      `  <Relationship Id="rId${index + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index + 1}.xml"/>`,
    );
  }
  parts.push(
    `  <Relationship Id="rId${slideCount + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>`,
    "</Relationships>",
  );
  return parts.join("\n");
}

function presentationXml(
  deck: SlideDeckInput,
  orientation: SlideOrientation,
): string {
  const cx = orientation === "landscape" ? 12192000 : 9144000;
  const cy = orientation === "landscape" ? 6858000 : 12192000;
  const slideIds = deck.slides.map(
    (_, index) => `    <p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`,
  );

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldMasterIdLst>
    <p:sldMasterId id="2147483648" r:id="rId1"/>
  </p:sldMasterIdLst>
  <p:notesMasterIdLst>
    <p:notesMasterId r:id="rId${deck.slides.length + 2}"/>
  </p:notesMasterIdLst>
  <p:sldIdLst>
${slideIds.join("\n")}
  </p:sldIdLst>
  <p:sldSz cx="${cx}" cy="${cy}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
  <p:defaultTextStyle>
    <a:defPPr/>
  </p:defaultTextStyle>
</p:presentation>`;
}

const groupShapeTreeStart = `
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>`;

function slideXml(slide: Slide): string {
  const shapesXml = slide.shapes
    .map(
      (shape, index) => `
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="${index + 2}" name="${escapeXml(shape.name)}"/>
          <p:cNvSpPr/>
          <p:nvPr/>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm>
            <a:off x="${Math.trunc(shape.xIn * 914400)}" y="${Math.trunc(shape.yIn * 914400)}"/>
            <a:ext cx="${Math.trunc(shape.wIn * 914400)}" cy="${Math.trunc(shape.hIn * 914400)}"/>
          </a:xfrm>
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr>
          <a:lstStyle/>
          <a:p>
            ${shape.text ? `<a:r><a:rPr lang="en-US"/><a:t>${escapeXml(shape.text)}</a:t></a:r>` : ""}
          </a:p>
        </p:txBody>
      </p:sp>`,
    )
    .join("");

  const imagesXml = slide.images
    .map(
      (image, index) => `
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="${slide.shapes.length + index + 2}" name="${escapeXml(image.id)}" descr="${escapeXml(image.id)}"/>
          <p:cNvPicPr/>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="rId${index + 2}"/>
          <a:stretch><a:fillRect/></a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm>
            <a:off x="0" y="0"/>
            <a:ext cx="${Math.trunc(image.widthIn * 914400)}" cy="${Math.trunc(image.heightIn * 914400)}"/>
          </a:xfrm>
        </p:spPr>
      </p:pic>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:cSld>
    <p:spTree>${groupShapeTreeStart}${shapesXml}${imagesXml}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

function slideRelsXml(
  slide: Slide,
  slideIndex: number,
  mediaNames: Map<SlideImage, string>,
): string {
  const relationships = slide.images.map((image, index) => {
    const name = mediaNames.get(image);
    if (!name)
      throw new SlideRefusedError(
        "Slide image is missing its media relationship.",
      );
    return `  <Relationship Id="rId${index + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`;
  });
  relationships.push(
    `  <Relationship Id="rId${slide.images.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${slideIndex}.xml"/>`,
  );
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
${relationships.join("\n")}
</Relationships>`;
}

function notesSlideXml(slide: Slide): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:cSld>
    <p:spTree>${groupShapeTreeStart}
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Notes Placeholder"/>
          <p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>
          <p:nvPr><p:ph type="body" idx="1"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr/>
        <p:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>${escapeXml(slide.notes.text)}</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:notes>`;
}

function notesSlideRelsXml(slideIndex: number): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${slideIndex}.xml"/>
</Relationships>`;
}

function coreXml(title: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${escapeXml(title)}</dc:title>
  <dcterms:created xsi:type="dcterms:W3CDTF">1970-01-01T00:00:00Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">1970-01-01T00:00:00Z</dcterms:modified>
  <dc:creator>OpenBot</dc:creator>
  <cp:revision>1</cp:revision>
</cp:coreProperties>`;
}

function appXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <ScaleCrop>false</ScaleCrop>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <Application>OpenBot</Application>
  <AppVersion>1.0</AppVersion>
  <DocSecurity>0</DocSecurity>
</Properties>`;
}

function defaultSlideMasterXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:cSld><p:spTree>${groupShapeTreeStart}</p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
  <p:txStyles>
    <p:titleStyle><a:lvl1pPr><a:defRPr sz="3200"/></a:lvl1pPr></p:titleStyle>
    <p:bodyStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:bodyStyle>
    <p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle>
  </p:txStyles>
</p:sldMaster>`;
}

function defaultSlideMasterRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;
}

function defaultSlideLayoutXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree>${groupShapeTreeStart}</p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;
}

function defaultSlideLayoutRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;
}

function defaultNotesMasterXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notesMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:cSld><p:spTree>${groupShapeTreeStart}</p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle>
</p:notesMaster>`;
}

function defaultNotesMasterRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;
}

function defaultThemeXml(): string {
  const accents = ["4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47"]
    .map(
      (color, index) =>
        `<a:accent${index + 1}><a:srgbClr val="${color}"/></a:accent${index + 1}>`,
    )
    .join("");
  const solidFills = ["phClr", "phClr", "phClr"]
    .map((color) => `<a:solidFill><a:schemeClr val="${color}"/></a:solidFill>`)
    .join("");
  const lines = [6350, 12700, 19050]
    .map(
      (width) =>
        `<a:ln w="${width}" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="GangNiaga">
  <a:themeElements>
    <a:clrScheme name="GangNiaga">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="0A0A0A"/></a:dk2>
      <a:lt2><a:srgbClr val="F5F5F5"/></a:lt2>
      ${accents}
      <a:hlink><a:srgbClr val="0563C1"/></a:hlink>
      <a:folHlink><a:srgbClr val="954F72"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="GangNiaga">
      <a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="GangNiaga">
      <a:fillStyleLst>${solidFills}</a:fillStyleLst>
      <a:lnStyleLst>${lines}</a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst>${solidFills}</a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;
}

function validateCoordinate(
  value: number,
  label: string,
  positive: boolean,
): void {
  if (
    !Number.isFinite(value) ||
    Math.abs(value) > SLIDE_MAX_COORDINATE_IN ||
    (positive && value <= 0)
  ) {
    throw new SlideRefusedError(
      `Slide ${label} is outside the supported range.`,
    );
  }
}

function validateInput(input: SlideDeckInput): void {
  if (typeof input?.title !== "string" || input.title.trim().length === 0) {
    throw new SlideRefusedError("Slide deck requires a non-empty title.");
  }
  if (!Array.isArray(input.slides) || input.slides.length === 0) {
    throw new SlideRefusedError("Slide deck requires at least one slide.");
  }
  if (input.slides.length > SLIDE_MAX_SLIDES) {
    throw new SlideRefusedError(
      `Slide deck exceeds ${SLIDE_MAX_SLIDES} slide limit.`,
    );
  }
  if (
    input.orientation &&
    !["landscape", "portrait"].includes(input.orientation)
  ) {
    throw new SlideRefusedError("Slide deck orientation is not supported.");
  }

  let totalBytes = Buffer.byteLength(input.title, "utf8");
  for (const slide of input.slides) {
    if (
      !slide ||
      typeof slide.id !== "string" ||
      typeof slide.title !== "string" ||
      slide.title.trim().length === 0 ||
      !Array.isArray(slide.shapes) ||
      !Array.isArray(slide.images) ||
      !slide.notes ||
      typeof slide.notes.text !== "string"
    ) {
      throw new SlideRefusedError(
        "Each slide requires a valid title, shapes, images and notes.",
      );
    }
    if (slide.shapes.length > SLIDE_MAX_SHAPES_PER_SLIDE) {
      throw new SlideRefusedError(
        `Slide exceeds ${SLIDE_MAX_SHAPES_PER_SLIDE} shape limit.`,
      );
    }
    if (slide.images.length > SLIDE_MAX_IMAGES_PER_SLIDE) {
      throw new SlideRefusedError(
        `Slide exceeds ${SLIDE_MAX_IMAGES_PER_SLIDE} image limit.`,
      );
    }

    totalBytes += Buffer.byteLength(slide.id, "utf8");
    totalBytes += Buffer.byteLength(slide.title, "utf8");
    totalBytes += Buffer.byteLength(slide.notes.text, "utf8");
    for (const shape of slide.shapes) {
      if (
        !shape ||
        typeof shape.id !== "string" ||
        typeof shape.name !== "string" ||
        (shape.text !== undefined && typeof shape.text !== "string")
      ) {
        throw new SlideRefusedError(
          "Slide shapes require valid IDs, names and text.",
        );
      }
      validateCoordinate(shape.xIn, "shape x offset", false);
      validateCoordinate(shape.yIn, "shape y offset", false);
      validateCoordinate(shape.wIn, "shape width", true);
      validateCoordinate(shape.hIn, "shape height", true);
      totalBytes += Buffer.byteLength(shape.id, "utf8");
      totalBytes += Buffer.byteLength(shape.name, "utf8");
      totalBytes += Buffer.byteLength(shape.text ?? "", "utf8");
    }
    for (const image of slide.images) {
      if (
        !image ||
        typeof image.id !== "string" ||
        typeof image.embedId !== "string" ||
        !(image.bytes instanceof Uint8Array)
      ) {
        throw new SlideRefusedError(
          "Slide images require valid IDs and bytes.",
        );
      }
      if (image.mimeType !== "image/png" && image.mimeType !== "image/jpeg") {
        throw new SlideRefusedError("Slide images must be PNG or JPEG.");
      }
      validateCoordinate(image.widthIn, "image width", true);
      validateCoordinate(image.heightIn, "image height", true);
      totalBytes += Buffer.byteLength(image.id, "utf8");
      totalBytes += image.bytes.byteLength;
    }
  }

  if (totalBytes > SLIDE_MAX_BYTES) {
    throw new SlideRefusedError(
      `Slide deck source exceeds ${Math.trunc(SLIDE_MAX_BYTES / 1024)} KiB worker limit.`,
    );
  }
}

export async function renderSlideDeck(
  input: SlideDeckInput,
  artifactId?: string,
): Promise<SlideDeckResult> {
  validateInput(input);
  if (artifactId !== undefined && !/^[a-zA-Z0-9_-]{1,64}$/.test(artifactId)) {
    throw new SlideRefusedError(
      "Slide artifact ID contains unsupported characters.",
    );
  }

  const orientation = input.orientation ?? "landscape";
  const images = input.slides.flatMap((slide) => slide.images);
  const mediaNames = new Map<SlideImage, string>();
  images.forEach((image, index) => {
    const extension = image.mimeType === "image/jpeg" ? "jpeg" : "png";
    mediaNames.set(image, `image${index + 1}.${extension}`);
  });

  const entries: ZipEntry[] = [
    {
      name: "[Content_Types].xml",
      data: Buffer.from(contentTypesXml(input), "utf8"),
    },
    { name: "_rels/.rels", data: Buffer.from(relsXml(), "utf8") },
    {
      name: "ppt/_rels/presentation.xml.rels",
      data: Buffer.from(presentationRelsXml(input.slides.length), "utf8"),
    },
    {
      name: "ppt/slideMasters/_rels/slideMaster1.xml.rels",
      data: Buffer.from(defaultSlideMasterRelsXml(), "utf8"),
    },
    {
      name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
      data: Buffer.from(defaultSlideLayoutRelsXml(), "utf8"),
    },
    {
      name: "ppt/presentation.xml",
      data: Buffer.from(presentationXml(input, orientation), "utf8"),
    },
    {
      name: "ppt/slideMasters/slideMaster1.xml",
      data: Buffer.from(defaultSlideMasterXml(), "utf8"),
    },
    {
      name: "ppt/slideLayouts/slideLayout1.xml",
      data: Buffer.from(defaultSlideLayoutXml(), "utf8"),
    },
    {
      name: "ppt/notesMasters/notesMaster1.xml",
      data: Buffer.from(defaultNotesMasterXml(), "utf8"),
    },
    {
      name: "ppt/notesMasters/_rels/notesMaster1.xml.rels",
      data: Buffer.from(defaultNotesMasterRelsXml(), "utf8"),
    },
    {
      name: "ppt/theme/theme1.xml",
      data: Buffer.from(defaultThemeXml(), "utf8"),
    },
    {
      name: "docProps/core.xml",
      data: Buffer.from(coreXml(input.title), "utf8"),
    },
    { name: "docProps/app.xml", data: Buffer.from(appXml(), "utf8") },
  ];

  input.slides.forEach((slide, index) => {
    const slideIndex = index + 1;
    entries.push(
      {
        name: `ppt/slides/slide${slideIndex}.xml`,
        data: Buffer.from(slideXml(slide), "utf8"),
      },
      {
        name: `ppt/slides/_rels/slide${slideIndex}.xml.rels`,
        data: Buffer.from(slideRelsXml(slide, slideIndex, mediaNames), "utf8"),
      },
      {
        name: `ppt/notesSlides/notesSlide${slideIndex}.xml`,
        data: Buffer.from(notesSlideXml(slide), "utf8"),
      },
      {
        name: `ppt/notesSlides/_rels/notesSlide${slideIndex}.xml.rels`,
        data: Buffer.from(notesSlideRelsXml(slideIndex), "utf8"),
      },
    );
  });

  for (const image of images) {
    const name = mediaNames.get(image);
    if (!name)
      throw new SlideRefusedError("Slide image is missing its media part.");
    entries.push({ name: `ppt/media/${name}`, data: Buffer.from(image.bytes) });
  }

  const zip = buildZip(entries);
  const digest = createHash("sha256").update(zip).digest("hex");
  const id =
    artifactId ??
    createHash("sha256")
      .update(`${digest}:${zip.byteLength}`)
      .digest("hex")
      .slice(0, 24);

  const dir = join(tmpdir(), "openbot-slide-artifacts");
  await mkdir(dir, { recursive: true });
  const path = join(dir, `${id}.pptx`);
  await writeFile(path, zip);

  return {
    kind: SLIDE_JOB_KIND,
    slideCount: input.slides.length,
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    byteLength: zip.byteLength,
    digest,
    artifactId: id,
    path,
  };
}
