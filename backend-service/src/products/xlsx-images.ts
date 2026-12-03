import * as xlsx from 'xlsx';
import { createHash } from 'crypto';

/**
 * Extracția imaginilor încorporate (floating pictures) dintr-un .xlsx.
 * SheetJS CE nu expune imaginile, dar include cititorul ZIP (CFB) — citim direct
 * drawing XML-urile și media, urmând relațiile OOXML (fără presupuneri de numerotare).
 *
 * Toate rândurile/coloanele sunt 0-based, exact ca în XML-ul Excel
 * (rândul 0-based 4 = rândul Excel 5), aliniat cu indexul din sheet_to_json({ header: 1 }).
 */

export interface SheetImage {
  row0: number;
  col0: number;
  rowEnd0: number;
  ext: string;
  data: Buffer;
  hash: string;
}

/** Un header „Picture" + coloanele nevide de pe același rând de antet (identifică tabelul). */
export interface PictureHeader {
  row0: number;
  col0: number;
  rowCols: number[];
}

export interface CellRange {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

export interface SheetImageInfo {
  images: SheetImage[];
  merges: CellRange[];
}

interface CfbEntry {
  content: Uint8Array | number[];
}
interface CfbApi {
  read(data: Buffer, opts: { type: 'buffer' }): unknown;
  find(cfb: unknown, path: string): CfbEntry | null;
}

const MIME_EXT: Record<string, string> = { jpeg: 'jpg', jpg: 'jpg', png: 'png', gif: 'gif', webp: 'webp' };

/** Normalizează o țintă relativă OOXML ("../media/image1.png") față de directorul sursă. */
function resolvePath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target;
  const parts = `${baseDir}/${target}`.split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return '/' + out.join('/');
}

function parseRels(xml: string): Map<string, string> {
  const rels = new Map<string, string>();
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[0])?.[1];
    const target = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
    if (id && target) rels.set(id, target);
  }
  return rels;
}

/** "B5:B13" → { r1: 4, c1: 1, r2: 12, c2: 1 } (0-based). */
export function parseRange(ref: string): CellRange | null {
  const toRC = (a: string) => {
    const m = /^([A-Z]+)(\d+)$/.exec(a);
    if (!m) return null;
    let c = 0;
    for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
    return { r: Number(m[2]) - 1, c: c - 1 };
  };
  const [a, b = a] = ref.split(':');
  const s = toRC(a);
  const e = toRC(b);
  if (!s || !e) return null;
  return { r1: s.r, c1: s.c, r2: e.r, c2: e.c };
}

export function extractSheetImages(buffer: Buffer): Map<string, SheetImageInfo> {
  const CFB = (xlsx as unknown as { CFB: CfbApi }).CFB;
  const cfb = CFB.read(buffer, { type: 'buffer' });
  const readText = (path: string): string | null => {
    const e = CFB.find(cfb, path);
    return e ? Buffer.from(e.content as Uint8Array).toString('utf8') : null;
  };
  const readBin = (path: string): Buffer | null => {
    const e = CFB.find(cfb, path);
    return e ? Buffer.from(e.content as Uint8Array) : null;
  };

  const result = new Map<string, SheetImageInfo>();
  const workbookXml = readText('/xl/workbook.xml');
  const workbookRels = readText('/xl/_rels/workbook.xml.rels');
  if (!workbookXml || !workbookRels) return result;
  const wbRels = parseRels(workbookRels);

  for (const m of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const name = /\bname="([^"]+)"/.exec(m[0])?.[1];
    const rid = /\br:id="([^"]+)"/.exec(m[0])?.[1];
    if (!name || !rid || !wbRels.has(rid)) continue;
    const sheetName = decodeXml(name);
    const sheetPath = resolvePath('/xl', wbRels.get(rid)!);
    const sheetDir = sheetPath.slice(0, sheetPath.lastIndexOf('/'));
    const sheetFile = sheetPath.slice(sheetPath.lastIndexOf('/') + 1);

    const sheetXml = readText(sheetPath) ?? '';
    const merges = [...sheetXml.matchAll(/<mergeCell ref="([^"]+)"/g)]
      .map((x) => parseRange(x[1]))
      .filter((x): x is CellRange => !!x);
    const info: SheetImageInfo = { images: [], merges };
    result.set(sheetName, info);

    const sheetRelsXml = readText(`${sheetDir}/_rels/${sheetFile}.rels`);
    const drawingRid = /<drawing r:id="([^"]+)"/.exec(sheetXml)?.[1];
    if (!sheetRelsXml || !drawingRid) continue;
    const drawingTarget = parseRels(sheetRelsXml).get(drawingRid);
    if (!drawingTarget) continue;
    const drawingPath = resolvePath(sheetDir, drawingTarget);
    const drawingDir = drawingPath.slice(0, drawingPath.lastIndexOf('/'));
    const drawingFile = drawingPath.slice(drawingPath.lastIndexOf('/') + 1);
    const drawingXml = readText(drawingPath);
    const drawingRelsXml = readText(`${drawingDir}/_rels/${drawingFile}.rels`);
    if (!drawingXml || !drawingRelsXml) continue;
    const dRels = parseRels(drawingRelsXml);

    const anchorRe = /<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g;
    for (const a of drawingXml.matchAll(anchorRe)) {
      const block = a[0];
      const from = /<xdr:from>([\s\S]*?)<\/xdr:from>/.exec(block)?.[1];
      const embed = /r:embed="([^"]+)"/.exec(block)?.[1];
      if (!from || !embed || !dRels.has(embed)) continue; // forme/grafice fără imagine
      const col0 = Number(/<xdr:col>(\d+)<\/xdr:col>/.exec(from)?.[1]);
      const row0 = Number(/<xdr:row>(\d+)<\/xdr:row>/.exec(from)?.[1]);
      const to = /<xdr:to>([\s\S]*?)<\/xdr:to>/.exec(block)?.[1];
      const rowEnd0 = to ? Number(/<xdr:row>(\d+)<\/xdr:row>/.exec(to)?.[1]) : row0;
      const mediaPath = resolvePath(drawingDir, dRels.get(embed)!);
      const data = readBin(mediaPath);
      if (!data || Number.isNaN(row0) || Number.isNaN(col0)) continue;
      const rawExt = mediaPath.slice(mediaPath.lastIndexOf('.') + 1).toLowerCase();
      info.images.push({
        row0,
        col0,
        rowEnd0: Number.isNaN(rowEnd0) ? row0 : rowEnd0,
        ext: MIME_EXT[rawExt] ?? rawExt,
        data,
        hash: createHash('sha1').update(data).digest('hex'),
      });
    }
    // Ordine determinată: sus→jos, stânga→dreapta
    info.images.sort((x, y) => x.row0 - y.row0 || x.col0 - y.col0);
  }
  return result;
}

function decodeXml(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Găsește imaginile unui produs:
 *  1. coloana „Picture" = cel mai apropiat header „Picture" deasupra rândului, la dreapta coloanei-cheie,
 *     al cărui rând de antet are și o etichetă în coloana-cheie („Model", „Product name"…) — astfel
 *     un sub-tabel alăturat început în mijlocul unui bloc (ex. K78) nu „fură" coloana Picture;
 *  2. blocul produsului = range-ul îmbinat (în coloana Picture sau coloana-cheie) care conține rândul,
 *     altfel doar rândul însuși;
 *  3. sunt acceptate doar imaginile ancorate în acea coloană, cu ancora complet în interiorul blocului.
 */
export function matchProductImages(
  info: SheetImageInfo,
  pictureHeaders: PictureHeader[],
  row0: number,
  keyCol0: number,
): { images: SheetImage[]; picCol0: number | null; block: [number, number]; reason: string } {
  const candidates = pictureHeaders.filter(
    (h) => h.row0 < row0 && h.col0 > keyCol0 && h.rowCols.includes(keyCol0),
  );
  if (candidates.length === 0) {
    return { images: [], picCol0: null, block: [row0, row0], reason: 'no-picture-column' };
  }
  const maxRow = Math.max(...candidates.map((h) => h.row0));
  const picCol0 = Math.min(...candidates.filter((h) => h.row0 === maxRow).map((h) => h.col0));

  const inMerge = (col: number) =>
    info.merges.find((m) => m.c1 <= col && col <= m.c2 && m.r1 <= row0 && row0 <= m.r2);
  const merge = inMerge(picCol0) ?? inMerge(keyCol0);
  const block: [number, number] = merge ? [merge.r1, merge.r2] : [row0, row0];

  const images = info.images.filter(
    (img) => img.col0 === picCol0 && img.row0 >= block[0] && img.row0 <= block[1] && img.rowEnd0 <= block[1] + 1,
  );
  return { images, picCol0, block, reason: images.length ? 'matched' : 'no-image-in-block' };
}
