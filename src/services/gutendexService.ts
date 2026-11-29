import type { CompileResult, ParsedManuscript, RawChapter } from '@/types/folio';
import { compileManuscript } from '@/engine/compiler';
import {
  extractWikisourceLinkedSubworks,
  extractWikisourceParagraphs,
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
  /** Verified Wikisource chapter pages for CORS-clean 1-tap downloads */
  wikisourcePages?: Array<{ chapterTitle: string; page: string; partTitle?: string }>;
  /** Root Wikisource page title for live-searched works */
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
    wikisourcePages: [
      { chapterTitle: 'I — Laying Plans', page: 'The_Art_of_War_(Sun)/Section_I' },
      { chapterTitle: 'II — Waging War', page: 'The_Art_of_War_(Sun)/Section_II' },
      { chapterTitle: 'III — Attack by Stratagem', page: 'The_Art_of_War_(Sun)/Section_III' },
    ],
  },
  {
    id: 1002,
    bookId: 'classic-great-gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    genre: 'Fiction',
    downloadCount: 94000,
    categories: ['popular', 'fiction'],
    wikisourcePages: [
      { chapterTitle: 'Chapter I', page: 'The_Great_Gatsby_(1953)/Chapter_1' },
      { chapterTitle: 'Chapter II', page: 'The_Great_Gatsby_(1953)/Chapter_2' },
      { chapterTitle: 'Chapter III', page: 'The_Great_Gatsby_(1953)/Chapter_3' },
    ],
  },
  {
    id: 1003,
    bookId: 'classic-pride-and-prejudice',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    genre: 'Fiction',
    downloadCount: 92000,
    categories: ['popular', 'fiction'],
    wikisourcePages: [
      { chapterTitle: 'Chapter I', page: 'Pride_and_Prejudice_(1817)/Chapter_1' },
      { chapterTitle: 'Chapter II', page: 'Pride_and_Prejudice_(1817)/Chapter_2' },
      { chapterTitle: 'Chapter III', page: 'Pride_and_Prejudice_(1817)/Chapter_3' },
      { chapterTitle: 'Chapter IV', page: 'Pride_and_Prejudice_(1817)/Chapter_4' },
    ],
  },
  {
    id: 1004,
    bookId: 'classic-the-prince',
    title: 'The Prince',
    author: 'Niccolò Machiavelli',
    genre: 'Philosophy',
    downloadCount: 88000,
    categories: ['popular', 'philosophy'],
    wikisourcePages: [
      { chapterTitle: 'Chapter I — Principalities', page: 'The_Prince_(Marriott)/Chapter_1' },
      { chapterTitle: 'Chapter II — Hereditary Principalities', page: 'The_Prince_(Marriott)/Chapter_2' },
      { chapterTitle: 'Chapter III — Mixed Principalities', page: 'The_Prince_(Marriott)/Chapter_3' },
    ],
  },
  {
    id: 1005,
    bookId: 'classic-war-of-the-worlds',
    title: 'The War of the Worlds',
    author: 'H. G. Wells',
    genre: 'Sci-Fi',
    downloadCount: 85000,
    categories: ['popular', 'scifi'],
    wikisourcePages: [
      {
        partTitle: 'Book I — The Coming of the Martians',
        chapterTitle: 'Chapter I — The Eve of the War',
        page: 'The_War_of_the_Worlds_(1898)/Book_1/Chapter_1',
      },
      {
        partTitle: 'Book I — The Coming of the Martians',
        chapterTitle: 'Chapter II — The Falling Star',
        page: 'The_War_of_the_Worlds_(1898)/Book_1/Chapter_2',
      },
      {
        partTitle: 'Book I — The Coming of the Martians',
        chapterTitle: 'Chapter III — On Horsell Common',
        page: 'The_War_of_the_Worlds_(1898)/Book_1/Chapter_3',
      },
    ],
  },
  {
    id: 1006,
    bookId: 'classic-sign-of-four',
    title: 'The Sign of the Four',
    author: 'Arthur Conan Doyle',
    genre: 'Mystery',
    downloadCount: 82000,
    categories: ['popular', 'mystery'],
    wikisourcePages: [
      { chapterTitle: 'Chapter I — The Science of Deduction', page: 'The_Sign_of_Four/Chapter_1' },
      { chapterTitle: 'Chapter II — The Statement of the Case', page: 'The_Sign_of_Four/Chapter_2' },
      { chapterTitle: 'Chapter III — In Quest of a Solution', page: 'The_Sign_of_Four/Chapter_3' },
    ],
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
    wikisourcePages: [
      { chapterTitle: 'Economy', page: 'Walden_(1854)_Thoreau/Economy' },
      {
        chapterTitle: 'Where I Lived, and What I Lived For',
        page: 'Walden_(1854)_Thoreau/Where_I_Lived,_and_What_I_Lived_For',
      },
    ],
  },
  {
    id: 1009,
    bookId: 'classic-alice-wonderland',
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    genre: 'Fiction',
    downloadCount: 75000,
    categories: ['popular', 'fiction', 'scifi'],
    wikisourcePages: [
      {
        chapterTitle: 'Chapter I — Down the Rabbit-Hole',
        page: "Alice's_Adventures_in_Wonderland_(1866)/Chapter_1",
      },
      {
        chapterTitle: 'Chapter II — The Pool of Tears',
        page: "Alice's_Adventures_in_Wonderland_(1866)/Chapter_2",
      },
      {
        chapterTitle: 'Chapter III — A Caucus-Race',
        page: "Alice's_Adventures_in_Wonderland_(1866)/Chapter_3",
      },
    ],
  },
  {
    id: 1010,
    bookId: 'classic-dorian-gray-full',
    title: 'The Picture of Dorian Gray',
    author: 'Oscar Wilde',
    genre: 'Fiction',
    downloadCount: 74000,
    categories: ['popular', 'fiction', 'scifi'],
    wikisourcePages: [
      { chapterTitle: 'Chapter I — The Studio', page: 'The_Picture_of_Dorian_Gray_(1891)/Chapter_1' },
      { chapterTitle: 'Chapter II — Lord Henry Wotton', page: 'The_Picture_of_Dorian_Gray_(1891)/Chapter_2' },
      { chapterTitle: 'Chapter III — Origin & Wit', page: 'The_Picture_of_Dorian_Gray_(1891)/Chapter_3' },
    ],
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
    wikisourcePages: [
      {
        chapterTitle: 'Book II — On the Morning Mind',
        page: 'The_Meditations_of_the_Emperor_Marcus_Antoninus/Book_2',
      },
      {
        chapterTitle: 'Book IV — The Inner Citadel',
        page: 'The_Meditations_of_the_Emperor_Marcus_Antoninus/Book_4',
      },
    ],
  },
];

const WIKISOURCE_API = 'https://en.wikisource.org/w/api.php';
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

function isSkippableSubpage(title: string): boolean {
  return /\/(?:index|preface|foreword|notes|appendix|glossary|title|cover|contents|illustrations|errata)/i.test(
    title
  );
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

async function fetchWikisourcePageHtml(page: string): Promise<{ html: string; title: string } | null> {
  const url = `${WIKISOURCE_API}?action=parse&page=${encodeURIComponent(
    page
  )}&prop=text&redirects=1&format=json&origin=*`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 220));
          continue;
        }
        return null;
      }
      const textBody = await res.text();
      if (!textBody.trim().startsWith('{')) {
        // Rate-limit plain-text response ("You are making too many requests...")
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 320));
          continue;
        }
        return null;
      }
      const json = JSON.parse(textBody) as {
        parse?: { title?: string; text?: { '*'?: string } };
      };
      const html = json.parse?.text?.['*'];
      if (!html) return null;
      return { html, title: json.parse?.title ?? page };
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 220));
      }
    }
  }
  return null;
}

async function discoverWikisourceSubpages(rootTitle: string): Promise<string[]> {
  const url = `${WIKISOURCE_API}?action=query&list=allpages&apprefix=${encodeURIComponent(
    `${rootTitle}/`
  )}&apnamespace=0&aplimit=10&format=json&origin=*`;

  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      query?: { allpages?: Array<{ title: string }> };
    };
    return (json.query?.allpages ?? [])
      .map((p) => p.title)
      .filter((t) => !isSkippableSubpage(t))
      .slice(0, 4);
  } catch {
    return [];
  }
}

/**
 * Fetches chapters sequentially (avoiding Wikimedia's concurrent `action=parse`
 * burst throttle) and resolves disambiguation / TOC pages automatically.
 */
export async function fetchAndCompileGutendexBook(book: GutendexBook): Promise<CompileResult> {
  const chapters: RawChapter[] = [];

  if (book.wikisourcePages && book.wikisourcePages.length > 0) {
    for (const entry of book.wikisourcePages) {
      const parsed = await fetchWikisourcePageHtml(entry.page);
      if (!parsed) continue;
      const paragraphs = extractWikisourceParagraphs(parsed.html);
      if (paragraphs.length >= 2) {
        chapters.push({
          title: entry.chapterTitle,
          ...(entry.partTitle ? { partTitle: entry.partTitle } : {}),
          paragraphs,
        });
      }
    }
  } else if (book.wikisourceRootPage) {
    const rootParsed = await fetchWikisourcePageHtml(book.wikisourceRootPage);
    const resolvedRootTitle = rootParsed?.title ?? book.wikisourceRootPage;
    const rootParagraphs = rootParsed ? extractWikisourceParagraphs(rootParsed.html) : [];

    // 1. Check direct subpages (`Book_Title/Chapter_1`, etc.)
    if (rootParagraphs.length < 6) {
      const subpages = await discoverWikisourceSubpages(resolvedRootTitle);
      for (const subTitle of subpages) {
        const parsed = await fetchWikisourcePageHtml(subTitle);
        if (!parsed) continue;
        const paragraphs = extractWikisourceParagraphs(parsed.html);
        if (paragraphs.length >= 2) {
          const shortLabel = subTitle.slice(resolvedRootTitle.length + 1).replace(/_/g, ' ').trim();
          chapters.push({
            title: shortLabel || subTitle,
            paragraphs,
          });
        }
      }
    }

    // 2. If root was a version/disambiguation page linking to another edition, follow linked subworks!
    if (chapters.length === 0 && rootParagraphs.length < 4 && rootParsed) {
      const linkedWorks = extractWikisourceLinkedSubworks(rootParsed.html, resolvedRootTitle);
      for (const linkedTitle of linkedWorks.slice(0, 3)) {
        const parsed = await fetchWikisourcePageHtml(linkedTitle);
        if (!parsed) continue;
        const paragraphs = extractWikisourceParagraphs(parsed.html);
        if (paragraphs.length >= 2) {
          chapters.push({
            title: normalizeDisplayTitle(linkedTitle.split('/').pop() ?? linkedTitle),
            paragraphs,
          });
          if (chapters.length >= 2) break;
        } else {
          // Linked edition might itself be a multi-chapter root (`Pride_and_Prejudice_(1817)`)
          const editionSubpages = await discoverWikisourceSubpages(parsed.title);
          for (const sub of editionSubpages.slice(0, 3)) {
            const subParsed = await fetchWikisourcePageHtml(sub);
            if (!subParsed) continue;
            const subParas = extractWikisourceParagraphs(subParsed.html);
            if (subParas.length >= 2) {
              const shortLabel = sub.slice(parsed.title.length + 1).replace(/_/g, ' ').trim();
              chapters.push({
                title: shortLabel || sub,
                paragraphs: subParas,
              });
            }
          }
          if (chapters.length > 0) break;
        }
      }
    }

    if (chapters.length === 0 && rootParagraphs.length >= 2) {
      chapters.push({
        title: book.title,
        paragraphs: rootParagraphs,
      });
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
