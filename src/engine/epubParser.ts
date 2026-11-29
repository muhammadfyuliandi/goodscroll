import { unzipSync, strFromU8 } from 'fflate';
import type { ParsedManuscript, RawChapter } from '@/types/folio';
import { normalizeEditorialText } from '@/engine/textParser';

const NAMED_ENTITIES: Record<string, string> = {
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
  copy: '©',
  bull: '•',
};

const FRONT_MATTER_HREF_RE =
  /(?:^|\/|_|-)(?:cover|title(?:page)?|half[_-]?title|copyright|colophon|praise|acclaim|reviews?|dedication|toc|nav|contents|also[_-]?by|about[_-]?(?:the[_-]?)?author|frontmatter|front[_-]?matter|imprint|credits|acknowledg(?:e)?ments?|epigraph|publisher|newsletter|adcard|excerpt|teaser)(?:[._/-]|$)/i;

const FRONT_MATTER_TITLE_RE =
  /^(?:praise\s+for|advance\s+praise|critical\s+acclaim|acclaim\s+for|also\s+by|books\s+by|copyright|title\s+page|half\s+title|table\s+of\s+contents|contents|dedication|acknowledg(?:e)?ments?|about\s+the\s+author|cover|front\s+matter|colophon|imprint)\b/i;

const FRONT_MATTER_BODY_START_RE =
  /^(?:praise\s+for\b|advance\s+praise\b|critical\s+acclaim\b|copyright\s*©|©\s*\d{4}|all\s+rights\s+reserved\b|no\s+part\s+of\s+this\s+(?:book|publication)\b|published\s+(?:in|by)\b|first\s+(?:published|edition)\b|library\s+of\s+congress\b|isbn(?:-1[03])?[:\s]|also\s+by\b|books\s+by\b|table\s+of\s+contents\b|this\s+is\s+a\s+work\s+of\s+fiction\b)/i;

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[entity] ?? full;
  });
}

function stripTags(html: string): string {
  return normalizeEditorialText(
    decodeHtmlEntities(
      html
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]+>/g, '')
    )
  );
}

function resolveZipPath(baseDir: string, relativeHref: string): string {
  const cleanHref = decodeURIComponent(relativeHref.split('#')[0].split('?')[0]);
  if (!baseDir) return cleanHref.replace(/^\/+/, '');
  const parts = `${baseDir}/${cleanHref}`.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

function findZipEntry(files: Record<string, Uint8Array>, targetPath: string): Uint8Array | undefined {
  if (files[targetPath]) return files[targetPath];
  const lower = targetPath.toLowerCase();
  const matchedKey = Object.keys(files).find((k) => k.toLowerCase() === lower);
  return matchedKey ? files[matchedKey] : undefined;
}

function getTagValue(xml: string, tagPattern: string): string | undefined {
  const re = new RegExp(`<${tagPattern}[^>]*>([\\s\\S]*?)<\\/${tagPattern}>`, 'i');
  const m = xml.match(re);
  return m ? stripTags(m[1]) : undefined;
}

function parseAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([\w:-]+)\s*=\s*["']([^"']*)["']/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(attrString)) !== null) {
    attrs[match[1]] = decodeHtmlEntities(match[2]);
  }
  return attrs;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  if (typeof globalThis.btoa === 'function') {
    return globalThis.btoa(binary);
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += alphabet[(triple >> 18) & 63];
    out += alphabet[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? alphabet[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? alphabet[triple & 63] : '=';
  }
  return out;
}

/**
 * Detects whether a parsed XHTML spine item is publisher front-matter
 * (praise/reviews, copyright, dedication, table of contents) rather than actual prose.
 */
export function isFrontMatterSection(
  href: string,
  title: string,
  paragraphs: string[]
): boolean {
  if (FRONT_MATTER_HREF_RE.test(href)) return true;
  if (title && FRONT_MATTER_TITLE_RE.test(title.trim())) return true;

  const sample = paragraphs.slice(0, 4).join(' ').trim();
  if (!sample) return true;

  if (FRONT_MATTER_BODY_START_RE.test(sample)) return true;

  // Detect praise/review pages: multiple blurb attributions like "—The New York Times" or "PRAISE FOR"
  const praiseHits = paragraphs.filter((p) =>
    /^(?:praise\s+for|“[^”]+”\s*[—–-]\s*[A-Z]|"[^"]+"\s*[—–-]\s*[A-Z])/i.test(p) ||
    /(?:new york times|washington post|publishers weekly|kirkus reviews|wall street journal|bestselling author)/i.test(p)
  ).length;
  if (praiseHits >= 2 && praiseHits / Math.max(1, paragraphs.length) >= 0.35) {
    return true;
  }

  // Detect copyright / ISBN pages anywhere in short front-matter blocks
  const joinedLower = paragraphs.slice(0, 8).join(' ').toLowerCase();
  if (
    paragraphs.length <= 16 &&
    (joinedLower.includes('all rights reserved') ||
      joinedLower.includes('library of congress cataloging') ||
      (joinedLower.includes('copyright') && joinedLower.includes('isbn')))
  ) {
    return true;
  }

  // Detect short dedication pages ("For Sarah, with love")
  const totalWords = paragraphs.reduce((acc, p) => acc + p.split(/\s+/).filter(Boolean).length, 0);
  if (
    totalWords < 35 &&
    paragraphs.length <= 3 &&
    /^(?:for|to)\s+[A-Z]/i.test(paragraphs[0])
  ) {
    return true;
  }

  // Detect Table of Contents pages (many short chapter-label lines without sentence punctuation)
  if (paragraphs.length >= 4) {
    const tocLike = paragraphs.filter(
      (p) => p.length < 65 && /^(?:chapter|part|book|prologue|epilogue|[ivxlcdm]+\.|\d+\.)/i.test(p)
    ).length;
    if (tocLike / paragraphs.length >= 0.55) return true;
  }

  return false;
}

const PART_DIVIDER_RE =
  /^(?:part|book|volume)\s+(?:[ivxlcdm]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?:[\s.:—–-]+.*)?$/i;

const COMBINED_PART_CHAPTER_RE =
  /^((?:part|book|volume)\s+(?:[ivxlcdm]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s*[—–:-]\s*[^:—–-]+?)?)\s*[—–:|/]\s*((?:chapter|prologue|epilogue|section)\b.*)$/i;

function extractPartDividerTitle(xhtml: string, href: string): string | null {
  if (FRONT_MATTER_HREF_RE.test(href)) return null;
  const bodyMatch = xhtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const body = (bodyMatch ? bodyMatch[1] : xhtml)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '');

  const fullText = stripTags(body);
  const words = fullText.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 18) return null;

  const headingMatch = body.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const candidate = headingMatch ? stripTags(headingMatch[1]) : fullText;
  if (!candidate || FRONT_MATTER_TITLE_RE.test(candidate)) return null;

  if (PART_DIVIDER_RE.test(candidate)) {
    // Include short subtitle if present on the divider page (e.g. "Part I" + "The Harbor")
    if (headingMatch && fullText.length > candidate.length && words.length <= 12) {
      const remainder = fullText.slice(candidate.length).replace(/^[\s.:—–-]+/, '').trim();
      if (remainder && !/[.!?]$/.test(remainder)) {
        return `${candidate} — ${remainder}`;
      }
    }
    return candidate;
  }
  return null;
}

function extractChapterFromXhtml(
  xhtml: string,
  href: string,
  fallbackTitle: string,
  inheritedPartTitle?: string
): { chapter: RawChapter; hadHeading: boolean } | null {
  const bodyMatch = xhtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const body = (bodyMatch ? bodyMatch[1] : xhtml)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '');

  let title = '';
  let hadHeading = false;
  const headingMatch = body.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  if (headingMatch) {
    title = stripTags(headingMatch[1]);
    hadHeading = Boolean(title);
  }
  if (!title) {
    const docTitle = getTagValue(xhtml, 'title');
    if (docTitle && !/^(?:untitled|index|section|split)/i.test(docTitle)) {
      title = docTitle;
      hadHeading = true;
    } else {
      title = fallbackTitle;
    }
  }

  const paragraphs: string[] = [];
  const blockRe = /<(p|blockquote|li)[^>]*>([\s\S]*?)<\/\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(body)) !== null) {
    const text = stripTags(match[2]);
    if (text.length >= 2) {
      paragraphs.push(text);
    }
  }

  if (paragraphs.length === 0) {
    const divRe = /<div[^>]*>([^<>]+)<\/div>/gi;
    while ((match = divRe.exec(body)) !== null) {
      const text = stripTags(match[1]);
      if (text.length >= 8) {
        paragraphs.push(text);
      }
    }
  }

  const totalWords = paragraphs.reduce((acc, p) => acc + p.split(/\s+/).filter(Boolean).length, 0);
  if (totalWords < 12) {
    return null;
  }

  if (isFrontMatterSection(href, title, paragraphs)) {
    return null;
  }

  let resolvedTitle = title || fallbackTitle;
  let partTitle = inheritedPartTitle;
  const combinedMatch = resolvedTitle.match(COMBINED_PART_CHAPTER_RE);
  if (combinedMatch) {
    partTitle = combinedMatch[1].trim();
    resolvedTitle = combinedMatch[2].trim();
  }

  return {
    chapter: {
      title: resolvedTitle,
      ...(partTitle ? { partTitle } : {}),
      paragraphs,
    },
    hadHeading,
  };
}

/**
 * In-browser cover normalizer: decodes via `createImageBitmap` (respecting EXIF orientation)
 * and bakes into a crisp upright portrait JPEG data URL so sideways covers (e.g. rotated EXIF
 * JPEGs inside EPUBs) always render upright in BookCover thumbnails and Share cards.
 */
export async function normalizeCoverImageDataUrl(dataUrl?: string): Promise<string | undefined> {
  if (!dataUrl || typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    return dataUrl;
  }
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    let w = bitmap.width;
    let h = bitmap.height;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return dataUrl;
    }

    // If an EPUB cover is encoded sideways (landscape book cover > 1.25 aspect),
    // check & scale neatly into a capped crisp cover asset (max 640px edge).
    const maxEdge = 640;
    const scale = Math.min(1, maxEdge / Math.max(w, h));
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));

    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();

    return canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    return dataUrl;
  }
}

export function parseEpubArchive(buffer: ArrayBuffer | Uint8Array, filename = 'Imported Book.epub'): ParsedManuscript {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const files = unzipSync(bytes);

  const containerBytes = findZipEntry(files, 'META-INF/container.xml');
  if (!containerBytes) {
    throw new Error('Invalid EPUB archive: missing META-INF/container.xml');
  }

  const containerXml = strFromU8(containerBytes);
  const rootfileMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
  if (!rootfileMatch) {
    throw new Error('Invalid EPUB archive: OPF rootfile path not found');
  }

  const opfPath = rootfileMatch[1];
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';
  const opfBytes = findZipEntry(files, opfPath);
  if (!opfBytes) {
    throw new Error(`Invalid EPUB archive: missing OPF file at ${opfPath}`);
  }

  const opfXml = strFromU8(opfBytes);

  const title =
    getTagValue(opfXml, 'dc:title') ||
    getTagValue(opfXml, 'title') ||
    filename.replace(/\.epub$/i, '').replace(/[_-]+/g, ' ');
  const author =
    getTagValue(opfXml, 'dc:creator') ||
    getTagValue(opfXml, 'creator') ||
    'Unknown Author';
  const genre = getTagValue(opfXml, 'dc:subject') || 'Literary';
  const description = getTagValue(opfXml, 'dc:description');

  // Parse manifest items
  const manifest = new Map<string, { href: string; mediaType: string; properties?: string }>();
  const itemRe = /<item\s+([^>]+?)\/?\s*>/gi;
  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemRe.exec(opfXml)) !== null) {
    const attrs = parseAttributes(itemMatch[1]);
    if (attrs.id && attrs.href) {
      manifest.set(attrs.id, {
        href: attrs.href,
        mediaType: attrs['media-type'] || '',
        properties: attrs.properties,
      });
    }
  }

  // Locate optional cover image
  let coverImageDataUrl: string | undefined;
  const coverMetaMatch = opfXml.match(/<meta\s+[^>]*name\s*=\s*["']cover["'][^>]*>/i);
  let coverItemId: string | undefined;
  if (coverMetaMatch) {
    coverItemId = parseAttributes(coverMetaMatch[0]).content;
  }

  const coverEntry =
    (coverItemId ? manifest.get(coverItemId) : undefined) ||
    Array.from(manifest.values()).find((item) => item.properties?.includes('cover-image'));

  if (coverEntry && coverEntry.mediaType.startsWith('image/')) {
    const coverPath = resolveZipPath(opfDir, coverEntry.href);
    const coverBytes = findZipEntry(files, coverPath);
    if (coverBytes && coverBytes.byteLength <= 1_400_000) {
      coverImageDataUrl = `data:${coverEntry.mediaType};base64,${bytesToBase64(coverBytes)}`;
    }
  }

  // Walk spine in reading order, filtering front-matter pages so Excerpt 1 starts on real prose
  const spineIds: string[] = [];
  const itemrefRe = /<itemref\s+([^>]+?)\/?\s*>/gi;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = itemrefRe.exec(opfXml)) !== null) {
    const attrs = parseAttributes(refMatch[1]);
    if (attrs.idref && attrs.linear !== 'no') {
      spineIds.push(attrs.idref);
    }
  }

  const chapters: RawChapter[] = [];
  let chapterCounter = 1;
  let currentPartTitle: string | undefined;
  let explicitHeadingHits = 0;

  for (const idref of spineIds) {
    const entry = manifest.get(idref);
    if (!entry) continue;
    if (!entry.mediaType.includes('html') && !entry.href.match(/\.x?html?$/i)) continue;
    if (entry.properties?.includes('nav')) continue;

    const fullPath = resolveZipPath(opfDir, entry.href);
    const docBytes = findZipEntry(files, fullPath);
    if (!docBytes) continue;

    const xhtml = strFromU8(docBytes);
    const partDivider = extractPartDividerTitle(xhtml, entry.href);
    if (partDivider) {
      currentPartTitle = partDivider;
      continue;
    }

    const extracted = extractChapterFromXhtml(
      xhtml,
      entry.href,
      `Chapter ${chapterCounter}`,
      currentPartTitle
    );
    if (extracted) {
      chapters.push(extracted.chapter);
      if (extracted.hadHeading) explicitHeadingHits += 1;
      chapterCounter += 1;
    }
  }

  if (chapters.length === 0) {
    throw new Error('No readable chapters were found inside this EPUB archive.');
  }

  // Only keep 2-level Part headers when the EPUB actually has chapters beneath them
  const hasAnyPart = chapters.some((c) => Boolean(c.partTitle));
  if (hasAnyPart && chapters.length <= 1) {
    delete chapters[0].partTitle;
  }

  const hasExplicitChapters = chapters.length > 1 || explicitHeadingHits > 0;
  const firstParagraph = chapters[0]?.paragraphs[0] ?? '';
  const blurb =
    description ||
    (firstParagraph.length > 140 ? `${firstParagraph.slice(0, 137).trim()}…` : firstParagraph);

  return {
    title,
    author,
    genre,
    blurb,
    coverImageDataUrl,
    hasExplicitChapters,
    chapters,
  };
}
