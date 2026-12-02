export type PptxSlide = {
  title: string;
  body?: string;
  notes?: string;
  imageUrl?: string;
};

export type GeneratePptxInput = {
  title: string;
  slides: PptxSlide[];
};

const CONTENT_TYPES_NS =
  "http://schemas.openxmlformats.org/package/2006/content-types";
const REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main";
const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const R_NS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const REL_OFFICE_DOCUMENT = `${R_NS}/officeDocument`;
const REL_SLIDE_MASTER = `${R_NS}/slideMaster`;
const REL_SLIDE = `${R_NS}/slide`;
const REL_NOTES_SLIDE = `${R_NS}/notesSlide`;
const REL_IMAGE = `${R_NS}/image`;
const _REL_THEME = `${R_NS}/theme`;
const REL_SLIDE_LAYOUT = `${R_NS}/slideLayout`;

const CT_DEFAULT_RELS =
  "application/vnd.openxmlformats-package.relationships+xml";
const CT_DEFAULT_XML = "application/xml";
const CT_PRES_MAIN =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml";
const CT_SLIDE =
  "application/vnd.openxmlformats-officedocument.presentationml.slide+xml";
const CT_NOTES =
  "application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml";
const CT_SLIDE_MASTER =
  "application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml";
const CT_SLIDE_LAYOUT =
  "application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml";
const CT_THEME = "application/vnd.openxmlformats-officedocument.theme+xml";
const CT_PNG = "image/png";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = (CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)) >>> 0;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16LE(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value, true);
}

function writeU32LE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value, true);
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/**
 * Build a minimal ZIP (OPC package) from entries using the "stored" (uncompressed)
 * compression method with data descriptors, so entries can be streamed without
 * seeking. Stored entries are valid OPC and open in PowerPoint, LibreOffice, etc.
 */
function zip(entries: ZipEntry[]): Uint8Array {
  const parts: Uint8Array[] = [];
  let offset = 0;
  const centralParts: Uint8Array[] = [];

  for (const entry of entries) {
    const nameBytes = new TextEncoder().encode(entry.name);
    const compBytes = entry.data;
    const crc = crc32(entry.data);

    // Local file header.
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lh = new DataView(localHeader.buffer, localHeader.byteOffset);
    writeU32LE(lh, 0, 0x04034b50); // signature
    writeU16LE(lh, 4, 20); // version needed to extract
    writeU16LE(lh, 6, 0x0008); // general purpose bit flag (bit 3: data descriptor)
    writeU16LE(lh, 8, 0); // compression method: stored
    writeU16LE(lh, 10, 0); // last mod time
    writeU16LE(lh, 12, 0); // last mod date
    writeU16LE(lh, 22, nameBytes.length); // file name length
    writeU16LE(lh, 24, 0); // extra field length
    localHeader.set(nameBytes, 30);

    // Data descriptor.
    const descriptor = new Uint8Array(16);
    const dd = new DataView(descriptor.buffer, descriptor.byteOffset);
    writeU32LE(dd, 0, 0x08074b50); // signature
    writeU32LE(dd, 4, crc);
    writeU32LE(dd, 8, compBytes.length);
    writeU32LE(dd, 12, entry.data.length);

    parts.push(localHeader, nameBytes, compBytes, descriptor);

    // Central directory record.
    const cdRecord = new Uint8Array(46 + nameBytes.length);
    const cd = new DataView(cdRecord.buffer, cdRecord.byteOffset);
    writeU32LE(cd, 0, 0x02014b50); // signature
    writeU16LE(cd, 4, 20); // version made by
    writeU16LE(cd, 6, 20); // version needed to extract
    writeU16LE(cd, 8, 0x0008); // general purpose bit flag
    writeU16LE(cd, 10, 0); // compression method: stored
    writeU16LE(cd, 12, 0); // last mod time
    writeU16LE(cd, 14, 0); // last mod date
    writeU32LE(cd, 16, crc);
    writeU32LE(cd, 20, compBytes.length);
    writeU32LE(cd, 24, entry.data.length);
    writeU16LE(cd, 28, nameBytes.length); // name length
    writeU16LE(cd, 30, 0); // extra field length
    writeU16LE(cd, 32, 0); // comment length
    writeU16LE(cd, 34, 0); // disk start number
    writeU16LE(cd, 36, 0); // internal file attributes
    writeU32LE(cd, 38, 0x00000020); // external file attributes (archive)
    writeU32LE(cd, 42, offset); // local header offset
    cdRecord.set(nameBytes, 46);
    centralParts.push(cdRecord);

    offset +=
      localHeader.length +
      nameBytes.length +
      compBytes.length +
      descriptor.length;
  }

  const centralData = concat(centralParts);
  const eocd = new Uint8Array(22);
  const eo = new DataView(eocd.buffer, eocd.byteOffset);
  writeU32LE(eo, 0, 0x06054b50); // signature
  writeU16LE(eo, 4, 0); // disk number
  writeU16LE(eo, 6, 0); // disk with central directory
  writeU16LE(eo, 8, entries.length); // entries on this disk
  writeU16LE(eo, 10, entries.length); // total entries
  writeU32LE(eo, 12, centralData.length); // central directory size
  writeU32LE(eo, 16, offset); // central directory offset
  writeU16LE(eo, 20, 0); // comment length

  return concat([...parts, centralData, eocd]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function contentTypes(slideCount: number, imageCount: number): string {
  const overrides: string[] = [];
  overrides.push(
    `<Override PartName="/ppt/presentation.xml" ContentType="${CT_PRES_MAIN}"/>`,
  );
  for (let i = 1; i <= slideCount; i++) {
    overrides.push(
      `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="${CT_SLIDE}"/>`,
    );
    overrides.push(
      `<Override PartName="/ppt/notesSlides/notes${i}.xml" ContentType="${CT_NOTES}"/>`,
    );
  }
  overrides.push(
    `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT_SLIDE_MASTER}"/>`,
  );
  overrides.push(
    `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT_SLIDE_LAYOUT}"/>`,
  );
  overrides.push(
    `<Override PartName="/ppt/theme/theme1.xml" ContentType="${CT_THEME}"/>`,
  );
  for (let i = 1; i <= imageCount; i++) {
    overrides.push(
      `<Override PartName="/ppt/media/image${i}.png" ContentType="${CT_PNG}"/>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${CONTENT_TYPES_NS}"><Default Extension="rels" ContentType="${CT_DEFAULT_RELS}"/><Default Extension="xml" ContentType="${CT_DEFAULT_XML}"/>${overrides.join("")}</Types>`;
}

function rels(
  relationships: { id: string; type: string; target: string }[],
): string {
  const items = relationships
    .map(
      (r) =>
        `<Relationship Id="${escapeXml(r.id)}" Type="${escapeXml(r.type)}" Target="${escapeXml(r.target)}"/>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}">${items}</Relationships>`;
}

function presentationXml(slideCount: number): string {
  const masters = `<sldMasterId id="2147483648" r:id="rId1"/>`;
  const slides = Array.from({ length: slideCount }, (_, i) => {
    const id = 256 + i;
    return `<sldId id="${id}" r:id="rId${i + 2}"/>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><presentation xmlns="${P_NS}" xmlns:a="${A_NS}" xmlns:r="${R_NS}"><sldMasterIdLst>${masters}</sldMasterIdLst><sldIdLst>${slides}</sldIdLst><sldSz cx="12192000" cy="6858000"/><notesSz cx="7500000" cy="7500000"/></presentation>`;
}

function _presentationRels(slideCount: number, _imageCount: number): string {
  const relationships: { id: string; type: string; target: string }[] = [
    {
      id: "rId1",
      type: REL_SLIDE_MASTER,
      target: "slideMasters/slideMaster1.xml",
    },
  ];
  let nextId = 2;
  for (let i = 1; i <= slideCount; i++) {
    relationships.push({
      id: `rId${nextId++}`,
      type: REL_SLIDE,
      target: `slides/slide${i}.xml`,
    });
  }
  return rels(relationships);
}

function slideMasterXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sldMaster xmlns="${P_NS}" xmlns:a="${A_NS}" xmlns:r="${R_NS}" cx="12192000" cy="6858000"><cSld><spTree><nvGrpSpPr><cNvPr id="1" name=""/><cNvPr/></nvGrpSpPr><grpSpPr><xfrm><off x="0" y="0"/><ext cx="0" cy="0"/></xfrm><ch/></grpSpPr></spTree><clrMapOvr><a:masterClrMapping/></clrMapOvr></cSld><clrMapOvr><a:masterClrMapping/></clrMapOvr><timing/><extLst/></sldMaster>`;
}

function slideLayoutXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sldLayout xmlns="${P_NS}" xmlns:a="${A_NS}" xmlns:r="${R_NS}" cx="12192000" cy="6858000" type="titleAndObject" preserveScheme="true"><cSld><spTree><nvGrpSpPr><cNvPr id="1" name=""/><cNvPr/></nvGrpSpPr><grpSpPr><xfrm><off x="0" y="0"/><ext cx="0" cy="0"/></xfrm><ch/></grpSpPr></spTree><clrMapOvr><a:masterClrMapping/></clrMapOvr></cSld><clrMapOvr><a:masterClrMapping/></clrMapOvr><timing/><extLst/></sldLayout>`;
}

function themeXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="${A_NS}" xmlns:r="${R_NS}"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="BFBFBF"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="FFC000"/></a:accent3><a:accent4><a:srgbClr val="5B9BD5"/></a:accent4><a:accent5><a:srgbClr val="70AD47"/></a:accent5><a:accent6><a:srgbClr val="7030A0"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme/></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
}

function docPropsCore(slideTitle: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escapeXml(slideTitle)}</dc:title></cp:coreProperties>`;
}

function docPropsApp(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>OpenBot Slides</Application><Slides>0</Slides></Properties>`;
}

function paragraphRuns(text: string): string {
  const paragraphs = text.split("\n").filter((p) => p.length > 0);
  if (paragraphs.length === 0) {
    return `<p><a:r><a:rPr lang="en-US"/><a:t></a:t></a:r></p>`;
  }
  return paragraphs
    .map(
      (para) =>
        `<p><a:r><a:rPr lang="en-US"/><a:t xml:space="preserve">${escapeXml(para)}</a:t></a:r></p>`,
    )
    .join("");
}

function shapeXml(
  id: number,
  name: string,
  x: number,
  y: number,
  cx: number,
  cy: number,
  body: string,
): string {
  return `<sp><nvSpPr><cNvPr id="${id}" name="${escapeXml(name)}"/><cNvPr/><v><rect/></v><nvPr/></nvSpPr><spPr><xfrm><off x="${x}" y="${y}"/><ext cx="${cx}" cy="${cy}"/></xfrm><prstGeom prst="rect"><a:avLst/></prstGeom><fill><a:srgbClr val="FFFFFF"/></fill></spPr><txBody><a:bodyPr/><a:lstStyle/>${body}</txBody></sp>`;
}

function slideXml(
  slideIndex: number,
  slide: PptxSlide,
  _notesRelId: number,
  imageRelIds: (number | undefined)[],
): string {
  const titleBody = paragraphRuns(slide.title);
  const bodyText = slide.body ? paragraphRuns(slide.body) : "";
  const titleShape = shapeXml(
    1,
    "Title",
    457200,
    457200,
    11277600,
    1371600,
    titleBody,
  );
  const bodyShape = slide.body
    ? shapeXml(2, "Body", 457200, 1981200, 11277600, 4401840, bodyText)
    : "";
  let imageShape = "";
  if (slide.imageUrl) {
    const relIndex = imageRelIds[slideIndex - 1];
    if (relIndex !== undefined) {
      imageShape = `<pic><nvPicPr><cNvPr id="${3 + slideIndex}" name="Image"/><cNvPr/></nvPicPr><blipFill><a:blip r:embed="rId${relIndex}"/><a:stretch><a:fillRect/></a:stretch></blipFill><spPr><xfrm><off x="457200" y="457200"/><ext cx="3048000" cy="2286000"/></xfrm><prstGeom prst="rect"/></spPr></pic>`;
    }
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sld xmlns="${P_NS}" xmlns:a="${A_NS}" xmlns:r="${R_NS}"><cSld><spTree>${titleShape}${bodyShape}${imageShape}</spTree><clrMapOvr><a:masterClrMapping/></clrMapOvr></cSld><clrMapOvr><a:masterClrMapping/></clrMapOvr><notes><notesSz cx="7500000" cy="7500000"/><notesStyle/><notesTx/></notes></sld>`;
}

function slideRels(
  slideIndex: number,
  notesRelId: number,
  hasImage: boolean,
): string {
  const items: { id: string; type: string; target: string }[] = [
    {
      id: `rId${notesRelId}`,
      type: REL_NOTES_SLIDE,
      target: `../notesSlides/notes${slideIndex}.xml`,
    },
  ];
  if (hasImage) {
    items.push({
      id: `rId${notesRelId + 1}`,
      type: REL_IMAGE,
      target: `../media/image${slideIndex}.png`,
    });
  }
  return rels(items);
}

function notesXml(_slideIndex: number, notes: string): string {
  const notesBody = notes ? paragraphRuns(notes) : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><notes xmlns="${P_NS}" xmlns:a="${A_NS}" xmlns:r="${R_NS}"><cSld><spTree><nvGrpSpPr><cNvPr id="1" name=""/><cNvPr/></nvGrpSpPr><grpSpPr><xfrm><off x="0" y="0"/><ext cx="0" cy="0"/></xfrm><ch/></grpSpPr></spTree><clrMapOvr><a:masterClrMapping/></clrMapOvr></cSld><notesTx><a:bodyPr/><a:lstStyle/>${notesBody}</notesTx></notes>`;
}

/**
 * Generate a real, editable .pptx (Open Packaging Convention ZIP) byte array
 * from slide data. Each slide gets a title shape, body shape, optional image,
 * and a linked speaker-notes slide.
 */
export async function generatePptx(
  input: GeneratePptxInput,
): Promise<Uint8Array> {
  const title = input.title ?? "Untitled";
  const slides = input.slides ?? [];
  const slideCount = slides.length;

  const images: { index: number; data: Uint8Array }[] = [];
  let imageCount = 0;
  const imageRelIds: (number | undefined)[] = [];

  for (let i = 0; i < slideCount; i++) {
    const slide = slides[i];
    if (!slide.imageUrl) {
      imageRelIds.push(undefined);
      continue;
    }
    let data: Uint8Array | null = null;
    try {
      const url = new URL(slide.imageUrl);
      if (url.protocol === "data:") {
        const match = /^data:image\/(png|jpeg);base64,(.*)$/i.exec(
          slide.imageUrl,
        );
        if (match) {
          data = Buffer.from(match[2], "base64");
        }
      }
    } catch {
      // Invalid or unreachable image URL — slide is still rendered without it.
    }
    if (data) {
      imageCount++;
      imageRelIds.push(imageCount);
      images.push({ index: imageCount, data });
    } else {
      imageRelIds.push(undefined);
    }
  }

  const entries: ZipEntry[] = [];
  const notesRelIds: number[] = [];

  entries.push({
    name: "[Content_Types].xml",
    data: new TextEncoder().encode(contentTypes(slideCount, imageCount)),
  });
  entries.push({
    name: "_rels/.rels",
    data: new TextEncoder().encode(
      rels([
        {
          id: "rId1",
          type: REL_OFFICE_DOCUMENT,
          target: "ppt/presentation.xml",
        },
      ]),
    ),
  });

  let relId = 1;
  const presentationRelationships: {
    id: string;
    type: string;
    target: string;
  }[] = [
    {
      id: `rId${relId++}`,
      type: REL_SLIDE_MASTER,
      target: "slideMasters/slideMaster1.xml",
    },
  ];
  for (let i = 1; i <= slideCount; i++) {
    presentationRelationships.push({
      id: `rId${relId++}`,
      type: REL_SLIDE,
      target: `slides/slide${i}.xml`,
    });
  }
  entries.push({
    name: "ppt/_rels/presentation.xml.rels",
    data: new TextEncoder().encode(rels(presentationRelationships)),
  });

  entries.push({
    name: "ppt/presentation.xml",
    data: new TextEncoder().encode(presentationXml(slideCount)),
  });
  entries.push({
    name: "ppt/slideMasters/slideMaster1.xml",
    data: new TextEncoder().encode(slideMasterXml()),
  });
  entries.push({
    name: "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    data: new TextEncoder().encode(
      rels([
        {
          id: "rId1",
          type: REL_SLIDE_LAYOUT,
          target: "../slideLayouts/slideLayout1.xml",
        },
      ]),
    ),
  });
  entries.push({
    name: "ppt/slideLayouts/slideLayout1.xml",
    data: new TextEncoder().encode(slideLayoutXml()),
  });
  entries.push({
    name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    data: new TextEncoder().encode(rels([])),
  });
  entries.push({
    name: "ppt/theme/theme1.xml",
    data: new TextEncoder().encode(themeXml()),
  });
  entries.push({
    name: "docProps/core.xml",
    data: new TextEncoder().encode(docPropsCore(title)),
  });
  entries.push({
    name: "docProps/app.xml",
    data: new TextEncoder().encode(docPropsApp()),
  });

  for (let i = 1; i <= slideCount; i++) {
    const slide = slides[i - 1];
    const notesRelId = relId++;
    notesRelIds.push(notesRelId);
    entries.push({
      name: `ppt/slides/slide${i}.xml`,
      data: new TextEncoder().encode(
        slideXml(i, slide, notesRelId, imageRelIds),
      ),
    });
    entries.push({
      name: `ppt/slides/_rels/slide${i}.xml.rels`,
      data: new TextEncoder().encode(
        slideRels(
          i,
          notesRelId,
          !!slides[i - 1].imageUrl && imageRelIds[i - 1] !== undefined,
        ),
      ),
    });
    entries.push({
      name: `ppt/notesSlides/notes${i}.xml`,
      data: new TextEncoder().encode(notesXml(i, slide.notes ?? "")),
    });
  }

  for (const image of images) {
    entries.push({
      name: `ppt/media/image${image.index}.png`,
      data: image.data,
    });
  }

  return zip(entries);
}
