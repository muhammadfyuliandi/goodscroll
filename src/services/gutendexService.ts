import type { CompileResult, ParsedManuscript, RawChapter } from '@/types/folio';
import { compileManuscript } from '@/engine/compiler';
import {
  extractWikisourceChaptersFromHtml,
  extractWikisourceLinkedSubworks,
  extractWikisourceParagraphs,
  fetchWikisourcePageHtml,
} from '@/services/classicCatalog';

export type GutendexCategory = 'popular' | 'philosophy' | 'fiction' | 'mystery' | 'scifi';

export interface GutendexCategorySpec {
  id: GutendexCategory;
  label: string;
}

export const GUTENDEX_CATEGORIES: GutendexCategorySpec[] = [
  { id: 'popular', label: 'Popular' },
  { id: 'philosophy', label: 'Philosophy' },
  { id: 'fiction', label: 'Fiction' },
  { id: 'mystery', label: 'Mystery' },
  { id: 'scifi', label: 'Sci-Fi' },
];

export interface GutendexBook {
  id: number;
  bookId: string;
  title: string;
  author: string;
  genre: string;
  coverUrl?: string;
  downloadCount: number;
  /** Verified Wikisource pages for single-page stories/essays */
  wikisourcePages?: Array<{ chapterTitle: string; page: string; partTitle?: string }>;
  /** Root Wikisource page title for multi-chapter auto-discovery & live-searched works */
  wikisourceRootPage?: string;
  categories?: GutendexCategory[];
}

const CURATED_CLASSICS: GutendexBook[] = [
  {
    id: 1001,
    bookId: 'classic-art-of-war',
    title: 'The Art of War',
    author: 'Sun Tzu',
    genre: 'Philosophy',
    downloadCount: 98000,
    categories: ['popular', 'philosophy'],
    wikisourceRootPage: 'The_Art_of_War_(Sun)',
  },
  {
    id: 1002,
    bookId: 'classic-great-gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    genre: 'Fiction',
    downloadCount: 94000,
    categories: ['popular', 'fiction'],
    wikisourceRootPage: 'The_Great_Gatsby_(1953)',
  },
  {
    id: 1003,
    bookId: 'classic-pride-and-prejudice',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    genre: 'Fiction',
    downloadCount: 92000,
    categories: ['popular', 'fiction'],
    wikisourceRootPage: 'Pride_and_Prejudice_(1817)',
  },
  {
    id: 1004,
    bookId: 'classic-the-prince',
    title: 'The Prince',
    author: 'Niccolò Machiavelli',
    genre: 'Philosophy',
    downloadCount: 88000,
    categories: ['popular', 'philosophy'],
    wikisourceRootPage: 'The_Prince_(Marriott)',
  },
  {
    id: 1005,
    bookId: 'classic-war-of-the-worlds',
    title: 'The War of the Worlds',
    author: 'H. G. Wells',
    genre: 'Sci-Fi',
    downloadCount: 85000,
    categories: ['popular', 'scifi'],
    wikisourceRootPage: 'The_War_of_the_Worlds_(1898)',
  },
  {
    id: 1006,
    bookId: 'classic-sign-of-four',
    title: 'The Sign of the Four',
    author: 'Arthur Conan Doyle',
    genre: 'Mystery',
    downloadCount: 82000,
    categories: ['popular', 'mystery'],
    wikisourceRootPage: 'The_Sign_of_the_Four',
  },
  {
    id: 1007,
    bookId: 'classic-self-reliance',
    title: 'Self-Reliance',
    author: 'Ralph Waldo Emerson',
    genre: 'Philosophy',
    downloadCount: 79000,
    categories: ['popular', 'philosophy'],
    wikisourcePages: [
      { chapterTitle: 'Self-Reliance', page: 'Essays:_First_Series/Self-Reliance' },
    ],
  },
  {
    id: 1008,
    bookId: 'classic-walden',
    title: 'Walden',
    author: 'Henry David Thoreau',
    genre: 'Philosophy',
    downloadCount: 77000,
    categories: ['philosophy', 'popular'],
    wikisourceRootPage: 'Walden_(1854)_Thoreau',
  },
  {
    id: 1009,
    bookId: 'classic-alice-wonderland',
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    genre: 'Fiction',
    downloadCount: 75000,
    categories: ['popular', 'fiction', 'scifi'],
    wikisourceRootPage: "Alice's_Adventures_in_Wonderland_(1866)",
  },
  {
    id: 1010,
    bookId: 'classic-dorian-gray-full',
    title: 'The Picture of Dorian Gray',
    author: 'Oscar Wilde',
    genre: 'Fiction',
    downloadCount: 74000,
    categories: ['popular', 'fiction', 'scifi'],
    wikisourceRootPage: 'The_Picture_of_Dorian_Gray_(1891)',
  },
  {
    id: 1011,
    bookId: 'classic-sherlock-bohemia',
    title: 'A Scandal in Bohemia',
    author: 'Arthur Conan Doyle',
    genre: 'Mystery',
    downloadCount: 72000,
    categories: ['mystery', 'popular'],
    wikisourcePages: [
      {
        chapterTitle: 'A Scandal in Bohemia',
        page: 'The_Strand_Magazine/Volume_2/Issue_7/A_Scandal_in_Bohemia',
      },
    ],
  },
  {
    id: 1012,
    bookId: 'classic-tell-tale-heart',
    title: 'The Tell-Tale Heart',
    author: 'Edgar Allan Poe',
    genre: 'Mystery',
    downloadCount: 70000,
    categories: ['mystery', 'fiction'],
    wikisourcePages: [
      {
        chapterTitle: 'The Tell-Tale Heart',
        page: 'The_Works_of_the_Late_Edgar_Allan_Poe_(1850)/Volume_1/The_Tell-Tale_Heart',
      },
    ],
  },
  {
    id: 1013,
    bookId: 'classic-murders-rue-morgue',
    title: 'The Murders in the Rue Morgue',
    author: 'Edgar Allan Poe',
    genre: 'Mystery',
    downloadCount: 68000,
    categories: ['mystery'],
    wikisourcePages: [
      {
        chapterTitle: 'The Murders in the Rue Morgue',
        page: 'Tales_(Poe)/The_Murders_in_the_Rue_Morgue',
      },
    ],
  },
  {
    id: 1014,
    bookId: 'classic-yellow-wallpaper',
    title: 'The Yellow Wallpaper',
    author: 'Charlotte Perkins Gilman',
    genre: 'Fiction',
    downloadCount: 66000,
    categories: ['fiction', 'mystery'],
    wikisourcePages: [{ chapterTitle: 'The Yellow Wallpaper', page: 'The_Yellow_Wall_Paper' }],
  },
  {
    id: 1015,
    bookId: 'classic-gift-of-the-magi',
    title: 'The Gift of the Magi',
    author: 'O. Henry',
    genre: 'Fiction',
    downloadCount: 64000,
    categories: ['fiction'],
    wikisourcePages: [
      { chapterTitle: 'The Gift of the Magi', page: 'The_Four_Million/The_Gift_of_the_Magi' },
    ],
  },
  {
    id: 1016,
    bookId: 'classic-marcus-meditations',
    title: 'Meditations',
    author: 'Marcus Aurelius',
    genre: 'Philosophy',
    downloadCount: 99000,
    categories: ['philosophy', 'popular'],
    wikisourceRootPage: 'The_Meditations_of_the_Emperor_Marcus_Antoninus',
  },
  {
    id: 1017,
    bookId: 'classic-odyssey',
    title: 'The Odyssey',
    author: 'Homer',
    genre: 'Fiction',
    downloadCount: 96000,
    categories: ['popular', 'fiction'],
    wikisourceRootPage: 'The_Odyssey_(Butler)',
  },
];

const WIKISOURCE_API = 'https://en.wikisource.org/w/api.php';
const MAX_DISCOVERED_CHAPTERS = 30;
const FETCH_BATCH_SIZE = 3;
const searchCache = new Map<string, GutendexBook[]>();

interface WikisourceSearchHit {
  pageid: number;
  title: string;
}

function normalizeDisplayTitle(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\s*\(\d{4}\)\s*$/g, '')
    .trim();
}

const SKIPPABLE_SUBPAGE_RE =
  /\/(?:index|preface|foreword|introduction|notes|appendix|glossary|title|cover|contents|illustrations|errata|bibliography|commentary|chronology|genealogical|life|apologies|appreciations|commentators|the text of|sun wu and|dedication|frontispiece)/i;

const CHAPTER_LIKE_SEGMENT_RE =
  /^(?:chapter|book|section|part|letter|act|canto|volume|prologue|epilogue)\b|^(?:\d+|[ivxlcdm]{1,6})\b/i;

const ROMAN_VALUES: Record<string, number> = {
  I: 1,
  V: 5,
  X: 10,
  L: 50,
  C: 100,
  D: 500,
  M: 1000,
};

export function romanToInt(raw: string): number | null {
  const s = raw.trim().toUpperCase();
  if (!s || !/^[IVXLCDM]+$/.test(s)) return null;
  let total = 0;
  for (let i = 0; i < s.length; i += 1) {
    const curr = ROMAN_VALUES[s[i]];
    const next = i + 1 < s.length ? ROMAN_VALUES[s[i + 1]] : 0;
    if (curr < next) {
      total -= curr;
    } else {
      total += curr;
    }
  }
  return total > 0 ? total : null;
}

function extractSegmentOrder(segment: string): { kind: number; num: number; text: string } {
  const clean = segment.replace(/_/g, ' ').trim();
  if (/^prologue\b/i.test(clean)) return { kind: 0, num: 0, text: clean.toLowerCase() };
  if (/^epilogue\b/i.test(clean)) return { kind: 2, num: 99999, text: clean.toLowerCase() };

  const arabicMatch = clean.match(/\b(\d+)\b/);
  if (arabicMatch) {
    return { kind: 1, num: Number.parseInt(arabicMatch[1], 10), text: clean.toLowerCase() };
  }

  const romanMatch = clean.match(
    /(?:^(?:chapter|book|section|part|letter|act|canto|volume)\s+|^)([IVXLCDM]{1,7})\b/i
  );
  if (romanMatch) {
    const val = romanToInt(romanMatch[1]);
    if (val !== null) {
      return { kind: 1, num: val, text: clean.toLowerCase() };
    }
  }

  return { kind: 1, num: Number.MAX_SAFE_INTEGER, text: clean.toLowerCase() };
}

export function naturalSubpageCompare(a: string, b: string, rootTitle: string): number {
  const prefix = `${rootTitle.replace(/_/g, ' ')}/`;
  const relA = a.replace(/_/g, ' ').startsWith(prefix)
    ? a.replace(/_/g, ' ').slice(prefix.length)
    : a.replace(/_/g, ' ');
  const relB = b.replace(/_/g, ' ').startsWith(prefix)
    ? b.replace(/_/g, ' ').slice(prefix.length)
    : b.replace(/_/g, ' ');

  const segsA = relA.split('/');
  const segsB = relB.split('/');
  const maxLen = Math.max(segsA.length, segsB.length);

  for (let i = 0; i < maxLen; i += 1) {
    const sa = segsA[i];
    const sb = segsB[i];
    if (sa === undefined) return -1;
    if (sb === undefined) return 1;

    const ka = extractSegmentOrder(sa);
    const kb = extractSegmentOrder(sb);
    if (ka.kind !== kb.kind) return ka.kind - kb.kind;
    if (ka.num !== kb.num) return ka.num - kb.num;
    const cmp = ka.text.localeCompare(kb.text);
    if (cmp !== 0) return cmp;
  }

  return 0;
}

export function filterAndSortWikisourceSubpages(
  subpages: string[],
  rootTitle: string,
  maxChapters: number = MAX_DISCOVERED_CHAPTERS
): string[] {
  const normalizedRoot = rootTitle.replace(/_/g, ' ');
  const prefix = `${normalizedRoot}/`;

  const cleaned = subpages.filter((title) => !SKIPPABLE_SUBPAGE_RE.test(title));

  // If the book has explicit chapter/book/section subpages, drop stray front/back-matter essays
  const chapterLike = cleaned.filter((title) => {
    const rel = title.replace(/_/g, ' ').startsWith(prefix)
      ? title.replace(/_/g, ' ').slice(prefix.length)
      : title.replace(/_/g, ' ');
    const segments = rel.split('/');
    return segments.some((seg) => CHAPTER_LIKE_SEGMENT_RE.test(seg.trim()));
  });

  // Drop intermediate container pages (e.g., `Book 1` when `Book 1/Chapter 1` also exists)
  const pool = chapterLike.length >= 2 ? chapterLike : cleaned;
  const leafPages = pool.filter((title) => {
    const withSlash = `${title.replace(/_/g, ' ')}/`;
    return !pool.some((other) => other.replace(/_/g, ' ').startsWith(withSlash));
  });

  return [...leafPages]
    .sort((a, b) => naturalSubpageCompare(a, b, rootTitle))
    .slice(0, maxChapters);
}

export async function searchGutendexBooks(
  query: string,
  category: GutendexCategory,
  signal?: AbortSignal
): Promise<GutendexBook[]> {
  const trimmed = query.trim();
  const cacheKey = `${category}::${trimmed.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  if (!trimmed) {
    const filtered =
      category === 'popular'
        ? [...CURATED_CLASSICS].sort((a, b) => b.downloadCount - a.downloadCount)
        : CURATED_CLASSICS.filter((b) => b.categories?.includes(category));
    searchCache.set(cacheKey, filtered);
    return filtered;
  }

  const lower = trimmed.toLowerCase();
  const localMatches = CURATED_CLASSICS.filter(
    (b) =>
      b.title.toLowerCase().includes(lower) ||
      b.author.toLowerCase().includes(lower) ||
      b.genre.toLowerCase().includes(lower)
  );

  const url = `${WIKISOURCE_API}?action=query&list=search&srsearch=${encodeURIComponent(
    trimmed
  )}&srnamespace=0&srlimit=14&format=json&origin=*`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return localMatches;

    const json = (await res.json()) as {
      query?: { search?: WikisourceSearchHit[] };
    };

    const seenTitles = new Set(localMatches.map((b) => b.title.toLowerCase()));
    const remoteHits: GutendexBook[] = [];

    for (const hit of json.query?.search ?? []) {
      if (hit.title.includes('/') && hit.title.split('/').length > 2) continue;
      if (/\(disambiguation\)/i.test(hit.title)) continue;

      const rootTitle = hit.title.includes('/') ? hit.title.split('/')[0] : hit.title;
      const cleanTitle = normalizeDisplayTitle(rootTitle);
      if (seenTitles.has(cleanTitle.toLowerCase())) continue;
      seenTitles.add(cleanTitle.toLowerCase());

      remoteHits.push({
        id: hit.pageid,
        bookId: `wikisource-${hit.pageid}`,
        title: cleanTitle,
        author: 'Public Domain Classic',
        genre:
          category === 'philosophy'
            ? 'Philosophy'
            : category === 'mystery'
              ? 'Mystery'
              : category === 'scifi'
                ? 'Sci-Fi'
                : 'Classic',
        downloadCount: 0,
        wikisourceRootPage: rootTitle,
      });
    }

    const combined = [...localMatches, ...remoteHits].slice(0, 20);
    searchCache.set(cacheKey, combined);
    return combined;
  } catch (err) {
    if (signal?.aborted) throw err;
    if (localMatches.length > 0) return localMatches;
    throw new Error('Could not reach free classics search right now. Check your connection and try again.');
  }
}

async function discoverWikisourceSubpages(rootTitle: string): Promise<string[]> {
  const normalizedRoot = rootTitle.replace(/_/g, ' ');
  const url = `${WIKISOURCE_API}?action=query&list=allpages&apprefix=${encodeURIComponent(
    `${normalizedRoot}/`
  )}&apnamespace=0&aplimit=100&format=json&origin=*`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      query?: { allpages?: Array<{ title: string }> };
    };
    const rawTitles = (json.query?.allpages ?? []).map((p) => p.title);
    return filterAndSortWikisourceSubpages(rawTitles, normalizedRoot, MAX_DISCOVERED_CHAPTERS);
  } catch {
    return [];
  }
}

interface ChapterFetchSpec {
  page: string;
  chapterTitle: string;
  partTitle?: string;
}

function buildChapterSpecsFromSubpages(subpages: string[], rootTitle: string): ChapterFetchSpec[] {
  const normalizedRoot = rootTitle.replace(/_/g, ' ');
  const prefix = `${normalizedRoot}/`;

  return subpages.map((subTitle) => {
    const displaySub = subTitle.replace(/_/g, ' ');
    const rel = displaySub.startsWith(prefix) ? displaySub.slice(prefix.length) : displaySub;
    const segments = rel
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length >= 2) {
      return {
        page: subTitle,
        partTitle: segments[0],
        chapterTitle: segments.slice(1).join(' — '),
      };
    }

    return {
      page: subTitle,
      chapterTitle: segments[0] || displaySub,
    };
  });
}

async function fetchChaptersInBatches(specs: ChapterFetchSpec[]): Promise<RawChapter[]> {
  const results: Array<RawChapter | null> = new Array(specs.length).fill(null);

  for (let start = 0; start < specs.length; start += FETCH_BATCH_SIZE) {
    const batch = specs.slice(start, start + FETCH_BATCH_SIZE);
    const settled = await Promise.all(
      batch.map(async (entry) => {
        const parsed = await fetchWikisourcePageHtml(entry.page);
        if (!parsed) return null;
        const paragraphs = extractWikisourceParagraphs(parsed.html);
        if (paragraphs.length < 2) return null;
        return {
          title: entry.chapterTitle,
          ...(entry.partTitle ? { partTitle: entry.partTitle } : {}),
          paragraphs,
        } satisfies RawChapter;
      })
    );
    for (let j = 0; j < settled.length; j += 1) {
      results[start + j] = settled[j];
    }
  }

  return results.filter((ch): ch is RawChapter => ch !== null);
}

/**
 * Fetches full multi-chapter books via Wikimedia's CDN-cached REST HTML API
 * (avoiding `action=parse` burst rate limits) with natural chapter sorting
 * and automatic disambiguation / single-page section splitting.
 */
export async function fetchAndCompileGutendexBook(book: GutendexBook): Promise<CompileResult> {
  let chapters: RawChapter[] = [];

  if (book.wikisourcePages && book.wikisourcePages.length > 0) {
    if (book.wikisourcePages.length === 1) {
      const only = book.wikisourcePages[0];
      const parsed = await fetchWikisourcePageHtml(only.page);
      if (parsed) {
        chapters = extractWikisourceChaptersFromHtml(parsed.html, only.chapterTitle);
      }
    } else {
      chapters = await fetchChaptersInBatches(book.wikisourcePages);
    }
  } else if (book.wikisourceRootPage) {
    // 1. Always check direct subpages first (never skip when root has a preface/TOC!)
    let bestRoot = book.wikisourceRootPage;
    let bestSubpages = await discoverWikisourceSubpages(book.wikisourceRootPage);

    // If a versions/disambiguation page happens to have only a few stray subpages (e.g.
    // `The Odyssey/Book IX, XI, XII`), check linked full editions (e.g. `The Odyssey (Butler)`
    // with 24 books) and prefer whichever has more chapters!
    let cachedRootParsed: { html: string; title: string } | null = null;
    if (bestSubpages.length <= 4) {
      cachedRootParsed = await fetchWikisourcePageHtml(book.wikisourceRootPage);
      if (cachedRootParsed) {
        const linkedWorks = extractWikisourceLinkedSubworks(
          cachedRootParsed.html,
          cachedRootParsed.title
        );
        for (const linkedTitle of linkedWorks.slice(0, 4)) {
          const editionSubpages = await discoverWikisourceSubpages(linkedTitle);
          if (editionSubpages.length > bestSubpages.length) {
            bestRoot = linkedTitle;
            bestSubpages = editionSubpages;
            if (bestSubpages.length >= 8) break;
          }
        }
      }
    }

    if (bestSubpages.length > 0) {
      chapters = await fetchChaptersInBatches(
        buildChapterSpecsFromSubpages(bestSubpages, bestRoot)
      );
    }

    // 2. If no subpages yielded chapters, fall back to root page (redirect, linked single-page, or section split)
    if (chapters.length === 0) {
      const rootParsed = cachedRootParsed ?? (await fetchWikisourcePageHtml(book.wikisourceRootPage));
      if (rootParsed) {
        const resolvedRootTitle = rootParsed.title;
        if (resolvedRootTitle.replace(/_/g, ' ') !== book.wikisourceRootPage.replace(/_/g, ' ')) {
          const redirectedSubpages = await discoverWikisourceSubpages(resolvedRootTitle);
          if (redirectedSubpages.length > 0) {
            chapters = await fetchChaptersInBatches(
              buildChapterSpecsFromSubpages(redirectedSubpages, resolvedRootTitle)
            );
          }
        }

        // 3. Check if root was a disambiguation/edition list linking to a single-page edition
        const rootParagraphs = extractWikisourceParagraphs(rootParsed.html);
        if (chapters.length === 0 && rootParagraphs.length < 4) {
          const linkedWorks = extractWikisourceLinkedSubworks(rootParsed.html, resolvedRootTitle);
          for (const linkedTitle of linkedWorks.slice(0, 3)) {
            const linkedParsed = await fetchWikisourcePageHtml(linkedTitle);
            if (!linkedParsed) continue;
            const split = extractWikisourceChaptersFromHtml(
              linkedParsed.html,
              normalizeDisplayTitle(linkedTitle.split('/').pop() ?? linkedTitle)
            );
            if (split.length > 0) {
              chapters.push(...split);
              if (chapters.length >= 2) break;
            }
          }
        }

        // 4. Single-page work: split by internal <h2>/<h3> sections if present
        if (chapters.length === 0) {
          chapters = extractWikisourceChaptersFromHtml(rootParsed.html, book.title);
        }
      }
    }
  }

  if (chapters.length === 0) {
    throw new Error(
      `Unable to load readable text for "${book.title}". Try another title or upload an EPUB.`
    );
  }

  const firstParagraph = chapters[0]?.paragraphs[0] ?? '';
  const blurb =
    firstParagraph.length > 140 ? `${firstParagraph.slice(0, 137).trim()}…` : firstParagraph;

  const manuscript: ParsedManuscript = {
    title: book.title,
    author: book.author,
    genre: book.genre,
    blurb,
    hasExplicitChapters: chapters.length > 1,
    chapters,
  };

  return compileManuscript(manuscript, {
    id: book.bookId,
    source: 'remote',
  });
}
