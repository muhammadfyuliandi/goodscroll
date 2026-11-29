import type { ParsedManuscript, RawChapter } from '@/types/folio';

export interface TextParseOptions {
  title?: string;
  author?: string;
  genre?: string;
  blurb?: string;
  filename?: string;
}

const PART_HEADING_RE =
  /^(?:#{1,3}\s+)?(?:PART|BOOK|VOLUME)\b(?:\s+(?:[IVXLCDM]+|\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE))?(?:[\s.:—–-]+.*)?$/i;

const CHAPTER_ONLY_HEADING_RE =
  /^(?:#{1,3}\s+(.+)|(?:CHAPTER|SECTION|LETTER|ACT|PROLOGUE|EPILOGUE)\b(?:\s+[IVXLCDM0-9]+)?(?:[\s.:—–-]+.*)?|[IVXLCDM]{1,6}\.(?:\s+.+)?)$/i;

const CHAPTER_HEADING_RE =
  /^(?:#{1,3}\s+(.+)|(?:CHAPTER|BOOK|PART|VOLUME|SECTION|LETTER|ACT|PROLOGUE|EPILOGUE)\b(?:\s+[IVXLCDM0-9]+)?(?:[\s.:—–-]+.*)?|[IVXLCDM]{1,6}\.(?:\s+.+)?)$/i;

function stripGutenbergBoilerplate(raw: string): string {
  let text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

  const startMatch = text.match(
    /\*{2,}\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*{2,}/i
  );
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  }

  const endMatch = text.match(
    /\*{2,}\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*{2,}/i
  );
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index);
  }

  // Strip common leading Gutenberg transcriber/producer note blocks
  text = text.replace(
    /^\s*(?:Produced by|Transcribed from|Updated editions will replace|E-text prepared by)[\s\S]{0,600}?\n{2,}/i,
    ''
  );

  return text.trim();
}

export function normalizeEditorialText(input: string): string {
  return input
    .replace(/\u00A0/g, ' ')
    .replace(/--+/g, '—')
    .replace(/\s+—\s+/g, ' — ')
    .replace(/\.\.\./g, '…')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function cleanFilenameToTitle(filename?: string): string {
  if (!filename) return 'Untitled Manuscript';
  return filename
    .replace(/\.(txt|md|markdown|epub)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractHeaderMetadata(text: string): {
  title?: string;
  author?: string;
  genre?: string;
  body: string;
} {
  const lines = text.split('\n');
  let title: string | undefined;
  let author: string | undefined;
  let genre: string | undefined;
  let consumed = 0;

  for (let i = 0; i < Math.min(lines.length, 12); i += 1) {
    const line = lines[i].trim();
    if (!line) {
      consumed = i + 1;
      continue;
    }

    const titleMeta = line.match(/^Title:\s*(.+)$/i);
    if (titleMeta) {
      title = titleMeta[1].trim();
      consumed = i + 1;
      continue;
    }

    const authorMeta = line.match(/^Author:\s*(.+)$/i);
    if (authorMeta) {
      author = authorMeta[1].trim();
      consumed = i + 1;
      continue;
    }

    const genreMeta = line.match(/^Genre:\s*(.+)$/i);
    if (genreMeta) {
      genre = genreMeta[1].trim();
      consumed = i + 1;
      continue;
    }

    if (i === 0 && line.startsWith('# ') && !CHAPTER_HEADING_RE.test(line.slice(2).trim())) {
      title = line.slice(2).trim();
      consumed = i + 1;
      continue;
    }

    if (title && !author && /^by\s+(.+)$/i.test(line)) {
      author = line.replace(/^by\s+/i, '').trim();
      consumed = i + 1;
      continue;
    }

    break;
  }

  return {
    title,
    author,
    genre,
    body: lines.slice(consumed).join('\n').trim(),
  };
}

function formatChapterHeading(rawLine: string): string {
  const cleaned = rawLine
    .replace(/^#{1,3}\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned === cleaned.toUpperCase() && cleaned.length > 4) {
    return cleaned
      .toLowerCase()
      .replace(/\b([ivxlcdm]+)\b/gi, (m) => (/^[ivxlcdm]+$/i.test(m) && m.length <= 5 ? m.toUpperCase() : m))
      .replace(/(^|[\s—–:-])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
  }
  return cleaned;
}

function isPartHeading(block: string): boolean {
  if (block.includes('\n')) return false;
  const trimmed = block.trim();
  if (!trimmed || trimmed.length > 88) return false;
  return PART_HEADING_RE.test(trimmed);
}

function isChapterSubheading(block: string): boolean {
  if (block.includes('\n')) return false;
  const trimmed = block.trim();
  if (!trimmed || trimmed.length > 88) return false;
  if (isPartHeading(trimmed)) return false;
  if (/[.!?]["”']?$/.test(trimmed) && !/^[IVXLCDM]+\.$/i.test(trimmed) && !/^#{1,3}\s/.test(trimmed)) {
    return false;
  }
  return CHAPTER_ONLY_HEADING_RE.test(trimmed);
}

function isLikelyHeading(block: string): boolean {
  if (block.includes('\n')) return false;
  const trimmed = block.trim();
  if (!trimmed || trimmed.length > 88) return false;
  if (/[.!?]["”']?$/.test(trimmed) && !/^[IVXLCDM]+\.$/i.test(trimmed) && !/^#{1,3}\s/.test(trimmed)) {
    return false;
  }
  return CHAPTER_HEADING_RE.test(trimmed);
}

function mergeSoftWrappedLines(block: string): string[] {
  const lines = block
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return lines.map(normalizeEditorialText).filter(Boolean);
  }

  // If multiple lines begin with quotation marks (dialogue scripts), keep them separate.
  const quotedLines = lines.filter((l) => /^[“"‘'—]/.test(l)).length;
  if (quotedLines >= 2) {
    return lines.map(normalizeEditorialText).filter(Boolean);
  }

  return [normalizeEditorialText(lines.join(' '))];
}

export function parseTextManuscript(rawText: string, options: TextParseOptions = {}): ParsedManuscript {
  const stripped = stripGutenbergBoilerplate(rawText);
  const extracted = extractHeaderMetadata(stripped);

  const title = options.title || extracted.title || cleanFilenameToTitle(options.filename);
  const author = options.author || extracted.author || 'Unknown Author';
  const genre = options.genre || extracted.genre || 'Literary';

  const rawBlocks = extracted.body
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  // Detect whether manuscript has BOTH Part-level headings AND Chapter-level headings
  const hasPartHeadings = rawBlocks.some((b) => isLikelyHeading(b) && isPartHeading(b));
  const hasSubChapterHeadings = rawBlocks.some((b) => isLikelyHeading(b) && isChapterSubheading(b));
  const useTwoLevelHierarchy = hasPartHeadings && hasSubChapterHeadings;

  const chapters: RawChapter[] = [];
  let currentChapter: RawChapter | null = null;
  let currentPartTitle: string | undefined;
  let explicitHeadingCount = 0;

  for (const block of rawBlocks) {
    if (isLikelyHeading(block)) {
      explicitHeadingCount += 1;
      const heading = formatChapterHeading(block);

      if (useTwoLevelHierarchy && isPartHeading(block)) {
        currentPartTitle = heading;
        currentChapter = null;
        continue;
      }

      currentChapter = {
        title: heading,
        ...(currentPartTitle ? { partTitle: currentPartTitle } : {}),
        paragraphs: [],
      };
      chapters.push(currentChapter);
      continue;
    }

    const paragraphs = mergeSoftWrappedLines(block);
    if (paragraphs.length === 0) continue;

    if (!currentChapter) {
      currentChapter = {
        title: currentPartTitle ? 'Introduction' : 'Opening',
        ...(currentPartTitle ? { partTitle: currentPartTitle } : {}),
        paragraphs: [],
      };
      chapters.push(currentChapter);
    }

    currentChapter.paragraphs.push(...paragraphs);
  }

  let resolvedTitle = title;
  let nonEmptyChapters = chapters.filter((ch) => ch.paragraphs.length > 0);
  if (
    nonEmptyChapters.length > 1 &&
    nonEmptyChapters[0].title === 'Opening' &&
    nonEmptyChapters[0].paragraphs.length === 1
  ) {
    const openingLine = nonEmptyChapters[0].paragraphs[0].trim();
    const openingWords = openingLine.split(/\s+/).filter(Boolean).length;
    if (openingWords <= 10 && !/[.!?…]/.test(openingLine)) {
      if (!options.title && !extracted.title) {
        resolvedTitle = openingLine;
      }
      nonEmptyChapters = nonEmptyChapters.slice(1);
    }
  }

  const hasExplicitChapters = explicitHeadingCount > 0;

  if (nonEmptyChapters.length === 0) {
    const fallbackParagraphs = mergeSoftWrappedLines(stripped);
    nonEmptyChapters.push({
      title: 'Section 1',
      paragraphs: fallbackParagraphs.length > 0 ? fallbackParagraphs : ['(Empty manuscript)'],
    });
  }

  const firstParagraph = nonEmptyChapters[0]?.paragraphs[0] ?? '';
  const blurb =
    options.blurb ||
    (firstParagraph.length > 140 ? `${firstParagraph.slice(0, 137).trim()}…` : firstParagraph);

  return {
    title: resolvedTitle,
    author,
    genre,
    blurb,
    hasExplicitChapters,
    chapters: nonEmptyChapters,
  };
}
