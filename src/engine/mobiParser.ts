import type { ParsedManuscript, RawChapter } from '@/types/folio';
import { normalizeEditorialText, parseTextManuscript } from '@/engine/textParser';

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return HTML_ENTITIES[entity] ?? full;
  });
}

function decodeBytes(bytes: Uint8Array, encoding: number): string {
  try {
    const label = encoding === 1252 ? 'windows-1252' : 'utf-8';
    return new TextDecoder(label, { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }
}

/**
 * Standard PalmDOC LZ77 decompression used by DRM-free MOBI/PRC ebooks.
 */
export function decompressPalmDoc(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;

  while (i < data.length) {
    const byte = data[i];
    i += 1;

    if (byte === 0) {
      out.push(0);
    } else if (byte >= 1 && byte <= 8) {
      // Literal run of `byte` bytes
      for (let j = 0; j < byte && i < data.length; j += 1) {
        out.push(data[i]);
        i += 1;
      }
    } else if (byte <= 0x7f) {
      // Literal ASCII character
      out.push(byte);
    } else if (byte >= 0xc0) {
      // Space + (byte ^ 0x80)
      out.push(0x20, byte ^ 0x80);
    } else {
      // 0x80..0xbf: LZ77 back-reference (distance + length)
      if (i >= data.length) break;
      const next = data[i];
      i += 1;
      const pair = ((byte << 8) | next) & 0x3fff;
      const distance = pair >> 3;
      const length = (pair & 0x07) + 3;
      if (distance === 0 || distance > out.length) continue;
      for (let j = 0; j < length; j += 1) {
        out.push(out[out.length - distance]);
      }
    }
  }

  return new Uint8Array(out);
}

function stripTrailingExtraBytes(record: Uint8Array, extraFlags: number): Uint8Array {
  let end = record.length;
  // Trailing multibyte entries indicated by bits 1..15
  for (let bit = 1; bit < 16; bit += 1) {
    if ((extraFlags & (1 << bit)) === 0) continue;
    let size = 0;
    let shift = 0;
    let pos = end - 1;
    while (pos >= 0 && shift < 28) {
      const b = record[pos];
      size |= (b & 0x7f) << shift;
      shift += 7;
      pos -= 1;
      if ((b & 0x80) !== 0) break;
    }
    if (size > 0 && size < end) {
      end -= size;
    }
  }
  // Bit 0: multibyte character overlap count in lowest 2 bits of final byte
  if ((extraFlags & 1) !== 0 && end > 0) {
    const overlap = (record[end - 1] & 0x03) + 1;
    if (overlap < end) end -= overlap;
  }
  return record.subarray(0, Math.max(0, end));
}

function parseExthMetadata(
  record0: Uint8Array,
  exthOffset: number,
  encoding: number
): { author?: string; title?: string; genre?: string; blurb?: string } {
  if (exthOffset + 12 > record0.length) return {};
  const view = new DataView(record0.buffer, record0.byteOffset, record0.byteLength);
  const magic = String.fromCharCode(
    record0[exthOffset],
    record0[exthOffset + 1],
    record0[exthOffset + 2],
    record0[exthOffset + 3]
  );
  if (magic !== 'EXTH') return {};

  const recordCount = view.getUint32(exthOffset + 8, false);
  let pos = exthOffset + 12;
  const meta: { author?: string; title?: string; genre?: string; blurb?: string } = {};

  for (let r = 0; r < recordCount && pos + 8 <= record0.length; r += 1) {
    const recType = view.getUint32(pos, false);
    const recLen = view.getUint32(pos + 4, false);
    if (recLen < 8 || pos + recLen > record0.length) break;

    const valueBytes = record0.subarray(pos + 8, pos + recLen);
    const value = decodeBytes(valueBytes, encoding).trim();

    if (recType === 100 && !meta.author && value) meta.author = value;
    if (recType === 503 && !meta.title && value) meta.title = value;
    if (recType === 105 && !meta.genre && value) meta.genre = value;
    if (recType === 103 && !meta.blurb && value) meta.blurb = value.replace(/<[^>]+>/g, '').trim();

    pos += recLen;
  }

  return meta;
}

function htmlToChapters(html: string): RawChapter[] {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '');

  const sections = cleaned.split(/<mbp:pagebreak\s*\/?>/i);
  const chapters: RawChapter[] = [];

  for (let sIdx = 0; sIdx < sections.length; sIdx += 1) {
    const chunk = sections[sIdx];
    const headingMatch = chunk.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
    const title = headingMatch
      ? normalizeEditorialText(decodeEntities(headingMatch[1].replace(/<[^>]+>/g, '')))
      : '';

    const paragraphs: string[] = [];
    const blockRe = /<(p|blockquote|div)[^>]*>([\s\S]*?)<\/\1>/gi;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(chunk)) !== null) {
      if (/<(p|div|blockquote)\b/i.test(m[2])) continue;
      const text = normalizeEditorialText(decodeEntities(m[2].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')));
      if (text.length >= 2) paragraphs.push(text);
    }

    const totalWords = paragraphs.reduce((acc, p) => acc + p.split(/\s+/).filter(Boolean).length, 0);
    if (totalWords >= 12) {
      chapters.push({
        title: title || `Chapter ${chapters.length + 1}`,
        paragraphs,
      });
    }
  }

  return chapters;
}

export function parseMobiArchive(
  buffer: ArrayBuffer | Uint8Array,
  filename = 'Imported Book.mobi'
): ParsedManuscript {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength < 96) {
    throw new Error('This file is too small to be a valid MOBI ebook.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // PalmDB header (first 78 bytes)
  const pdbName = decodeBytes(bytes.subarray(0, 32), 1252).replace(/\0+$/g, '').trim();
  const numRecords = view.getUint16(76, false);
  if (numRecords < 2 || 78 + numRecords * 8 > bytes.byteLength) {
    throw new Error('Invalid MOBI container header.');
  }

  const recordOffsets: number[] = [];
  for (let i = 0; i < numRecords; i += 1) {
    recordOffsets.push(view.getUint32(78 + i * 8, false));
  }

  const getRecord = (index: number): Uint8Array => {
    const start = recordOffsets[index];
    const end = index + 1 < recordOffsets.length ? recordOffsets[index + 1] : bytes.byteLength;
    return bytes.subarray(start, Math.max(start, end));
  };

  const record0 = getRecord(0);
  if (record0.length < 16) {
    throw new Error('Corrupt MOBI record 0 header.');
  }

  const r0View = new DataView(record0.buffer, record0.byteOffset, record0.byteLength);
  const compression = r0View.getUint16(0, false);
  const textRecordCount = Math.min(r0View.getUint16(8, false), numRecords - 1);
  const encryptionType = r0View.getUint16(12, false);

  if (encryptionType !== 0) {
    throw new Error(
      'This MOBI file is DRM-protected. Goodscroll supports DRM-free EPUB, MOBI, TXT, and MD files.'
    );
  }

  if (compression !== 1 && compression !== 2) {
    throw new Error(
      'This MOBI file uses Huffman/CDIC compression (older KF7). Try converting it to EPUB for the cleanest reading experience.'
    );
  }

  // Optional MOBI header starting at byte 16 of record 0
  let encoding = 65001;
  let fullTitle = '';
  let extraFlags = 0;
  let exthMeta: { author?: string; title?: string; genre?: string; blurb?: string } = {};

  if (record0.length >= 132) {
    const mobiMagic = String.fromCharCode(record0[16], record0[17], record0[18], record0[19]);
    if (mobiMagic === 'MOBI') {
      const mobiHeaderLen = r0View.getUint32(20, false);
      encoding = r0View.getUint32(28, false) || 65001;
      const fullNameOffset = r0View.getUint32(84, false);
      const fullNameLength = r0View.getUint32(88, false);
      if (fullNameOffset > 0 && fullNameOffset + fullNameLength <= record0.length) {
        fullTitle = decodeBytes(record0.subarray(fullNameOffset, fullNameOffset + fullNameLength), encoding).trim();
      }
      if (record0.length >= 244 && mobiHeaderLen >= 228) {
        extraFlags = r0View.getUint16(242, false);
      }
      const exthFlags = r0View.getUint32(128, false);
      if ((exthFlags & 0x40) !== 0) {
        exthMeta = parseExthMetadata(record0, 16 + mobiHeaderLen, encoding);
      }
    }
  }

  // Decompress & join all text records
  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  for (let i = 1; i <= textRecordCount; i += 1) {
    const rawRec = stripTrailingExtraBytes(getRecord(i), extraFlags);
    const decodedRec = compression === 2 ? decompressPalmDoc(rawRec) : rawRec;
    chunks.push(decodedRec);
    totalLen += decodedRec.length;
  }

  const combined = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }

  const rawContent = decodeBytes(combined, encoding);
  const title =
    exthMeta.title ||
    fullTitle ||
    pdbName ||
    filename.replace(/\.(mobi|prc)$/i, '').replace(/[_-]+/g, ' ');
  const author = exthMeta.author || 'Unknown Author';
  const genre = exthMeta.genre || 'Literary';

  // Extract chapters from MOBI HTML markup or fall back to plain-text chapter parser
  const hasHtml = /<(p|div|h1|h2|html|body|mbp:pagebreak)\b/i.test(rawContent);
  if (hasHtml) {
    const chapters = htmlToChapters(rawContent);
    if (chapters.length > 0) {
      const firstPara = chapters[0]?.paragraphs[0] ?? '';
      return {
        title,
        author,
        genre,
        blurb:
          exthMeta.blurb ||
          (firstPara.length > 140 ? `${firstPara.slice(0, 137).trim()}…` : firstPara),
        chapters,
      };
    }
  }

  const plainText = decodeEntities(rawContent.replace(/<[^>]+>/g, '\n'));
  return parseTextManuscript(plainText, {
    title,
    author,
    genre,
    blurb: exthMeta.blurb,
    filename,
  });
}
