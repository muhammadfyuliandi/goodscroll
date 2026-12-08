import type { CompiledBook, ParsedManuscript, RawChapter } from '@/types/folio';
import { compileManuscript } from '@/engine/compiler';
import { normalizeEditorialText } from '@/engine/textParser';

export interface LiveClassicSpec {
  id: string;
  title: string;
  author: string;
  genre: string;
  blurb: string;
  pages: Array<{ chapterTitle: string; page: string }>;
}

/**
 * 3 curated public-domain optional starter classics fetched via Wikimedia's
 * CORS-enabled Wikisource API so brand-new users with no uploaded books yet
 * can immediately experience Goodscroll's reading ritual.
 */
export const STARTER_CLASSIC_SPECS: LiveClassicSpec[] = [
  {
    id: 'classic-marcus-meditations',
    title: 'Meditations',
    author: 'Marcus Aurelius',
    genre: 'Philosophy',
    blurb: 'Private Stoic journal of a Roman emperor on stillness, discipline, and meeting chaos with reason.',
    pages: [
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
  {
    id: 'classic-sherlock-bohemia',
    title: 'A Scandal in Bohemia',
    author: 'Arthur Conan Doyle',
    genre: 'Mystery',
    blurb: 'Sherlock Holmes matches wits with Irene Adler over a royal photograph in foggy London.',
    pages: [
      {
        chapterTitle: 'A Scandal in Bohemia',
        page: 'The_Strand_Magazine/Volume_2/Issue_7/A_Scandal_in_Bohemia',
      },
    ],
  },
  {
    id: 'classic-wilde-dorian-gray',
    title: 'The Picture of Dorian Gray',
    author: 'Oscar Wilde',
    genre: 'Classics',
    blurb: 'Wit, beauty, and a secret portrait that ages in place of its dangerously charming subject.',
    pages: [
      {
        chapterTitle: 'Chapter I — The Studio',
        page: 'The_Picture_of_Dorian_Gray_(1891)/Chapter_1',
      },
    ],
  },
];

const ENTITY_MAP: Record<string, string> = {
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

function decodeHtml(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const n = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : full;
    }
    if (entity.startsWith('#')) {
      const n = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : full;
    }
    return ENTITY_MAP[entity] ?? full;
  });
}

function isEditorialBoilerplate(text: string): boolean {
  return (
    /^\.mw-parser-output\b/i.test(text) ||
    /^layout\s+\d/i.test(text) ||
    /^for\s+[\w'’]+\s+commentary\s+on\s+this\s+book/i.test(text) ||
    /^written\s+(?:at|in|among)\s+the\s+quadi/i.test(text) ||
    /^this\s+work\s+is\s+in\s+the\s+public\s+domain/i.test(text) ||
    /^public\s+domain\b/i.test(text) ||
    /^return\s+to\s+the\s+top/i.test(text) ||
    /^sister\s+projects/i.test(text) ||
    /^versions\s+of\b/i.test(text)
  );
}

const BOILERPLATE_DOM_SELECTOR = [
  'style',
  'script',
  'noscript',
  'sup',
  '.ws-noexport',
  '.wst-header',
  '.wst-footer',
  '.headertemplate',
  '.footertemplate',
  '.noprint',
  '.mw-editsection',
  '.pagenum',
  '.ws-pagenum',
  '#headerContainer',
  '#ws-data',
  '#ws-footer',
  '.sister-wikipedia',
  '.licenseContainer',
].join(', ');

/**
 * Extracts clean prose paragraphs from Wikisource `action=parse` HTML.
 * Crucially preserves `<table>`-layout translations (such as Sun Tzu's *The Art of War*
 * and side-by-side classical texts) while stripping Wikisource header/footer chrome
 * and inline TemplateStyles `<style>` blocks.
 */
export function extractWikisourceParagraphs(html: string): string[] {
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll(BOILERPLATE_DOM_SELECTOR).forEach((node) => node.remove());

      const paragraphs: string[] = [];
      const blocks = doc.querySelectorAll('p, dd');

      blocks.forEach((el) => {
        // Skip nested <p> inside another <p>/<dd> to avoid duplicate extraction
        if (el.parentElement?.closest('p, dd')) return;
        const raw = el.textContent ?? '';
        const plain = normalizeEditorialText(raw).replace(
          /^\s*(?:[IVXLCDM]{1,5}|\d{1,3})\.\s+/,
          ''
        );
        if (plain.length < 24) return;
        if (isEditorialBoilerplate(plain)) return;
        paragraphs.push(plain);
      });

      if (paragraphs.length >= 2) {
        return paragraphs.slice(0, 300);
      }
    } catch {
      // Fall through to regex extractor in non-DOM environments
    }
  }

  // Regex fallback (Node/Vitest without DOMParser): strip styles/scripts/headers,
  // but NEVER strip prose `<table>` containers!
  const sanitized = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<sup[\s\S]*?<\/sup>/gi, '')
    .replace(/<span[^>]*class="[^"]*pagenum[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
    .replace(
      /<table[^>]*class="[^"]*(?:ws-noexport|wst-header|headertemplate|footertemplate|noprint)[^"]*"[^>]*>[\s\S]*?<\/table>/gi,
      ''
    )
    .replace(
      /<div[^>]*class="[^"]*(?:ws-noexport|wst-header|wst-footer|headertemplate|footertemplate|noprint|mw-editsection)[^"]*"[^>]*>[\s\S]*?<\/div>/gi,
      ''
    );

  const paragraphs: string[] = [];
  const pRe = /<(?:p|dd)[^>]*>([\s\S]*?)<\/(?:p|dd)>/gi;
  let m: RegExpExecArray | null;

  while ((m = pRe.exec(sanitized)) !== null) {
    const plain = normalizeEditorialText(
      decodeHtml(
        m[1]
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<br\s*\/?>/gi, ' ')
          .replace(/<[^>]+>/g, '')
      )
    ).replace(/^\s*(?:[IVXLCDM]{1,5}|\d{1,3})\.\s+/, '');
    if (plain.length < 24) continue;
    if (isEditorialBoilerplate(plain)) continue;
    paragraphs.push(plain);
  }

  return paragraphs.slice(0, 300);
}

const SKIPPABLE_SECTION_HEADING_RE =
  /^(?:contents|table of contents|notes|footnotes|references|bibliography|external links|see also|navigation|license|public domain)$/i;

/**
 * Splits a single Wikisource HTML page into multiple chapters if it contains
 * >= 2 substantial `<h2>`/`<h3>` sections (e.g., multi-part short stories or
 * single-page books); otherwise returns a single chapter with fallbackTitle.
 */
export function extractWikisourceChaptersFromHtml(
  html: string,
  fallbackTitle: string
): RawChapter[] {
  const sanitized = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '');

  const headingRe = /<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const matches: Array<{ title: string; start: number; end: number }> = [];
  let m: RegExpExecArray | null;

  while ((m = headingRe.exec(sanitized)) !== null) {
    const rawHeading = normalizeEditorialText(
      decodeHtml(
        m[2]
          .replace(/<span[^>]*class="[^"]*mw-editsection[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '')
          .replace(/<[^>]+>/g, '')
      )
    );
    if (!rawHeading || rawHeading.length > 96) continue;
    if (SKIPPABLE_SECTION_HEADING_RE.test(rawHeading)) continue;
    matches.push({ title: rawHeading, start: m.index, end: m.index + m[0].length });
  }

  if (matches.length >= 2) {
    const sections: RawChapter[] = [];
    for (let i = 0; i < matches.length; i += 1) {
      const sliceStart = matches[i].end;
      const sliceEnd = i + 1 < matches.length ? matches[i + 1].start : sanitized.length;
      const chunkHtml = sanitized.slice(sliceStart, sliceEnd);
      const paragraphs = extractWikisourceParagraphs(chunkHtml);
      if (paragraphs.length >= 2) {
        sections.push({
          title: matches[i].title,
          paragraphs,
        });
      }
    }
    if (sections.length >= 2) {
      return sections;
    }
  }

  const allParagraphs = extractWikisourceParagraphs(html);
  if (allParagraphs.length >= 2) {
    return [{ title: fallbackTitle, paragraphs: allParagraphs }];
  }
  return [];
}

/**
 * Fetches rendered HTML for a Wikisource page using Wikimedia's CDN-cached
 * REST HTML endpoint (CORS-enabled, avoids `action=parse` burst 429s),
 * falling back to `action=parse` only if needed.
 */
export async function fetchWikisourcePageHtml(
  page: string
): Promise<{ html: string; title: string } | null> {
  const normalizedPage = page.replace(/ /g, '_');
  const restUrl = `https://en.wikisource.org/api/rest_v1/page/html/${encodeURIComponent(
    normalizedPage
  )}?redirect=true`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(restUrl);
      if (res.ok) {
        const html = await res.text();
        if (html && html.length > 100 && !/<title>Wikimedia Error<\/title>/i.test(html)) {
          return { html, title: page.replace(/_/g, ' ') };
        }
      }
      if (res.status === 404) {
        break;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }

  // Fallback to MediaWiki action=parse API
  const parseUrl = `https://en.wikisource.org/w/api.php?action=parse&page=${encodeURIComponent(
    page
  )}&prop=text&redirects=1&format=json&origin=*`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(parseUrl);
      if (!res.ok) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        return null;
      }
      const textBody = await res.text();
      if (!textBody.trim().startsWith('{')) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 500));
          continue;
        }
        return null;
      }
      const json = JSON.parse(textBody) as {
        parse?: { title?: string; text?: { '*'?: string } };
      };
      const html = json.parse?.text?.['*'];
      if (!html) return null;
      return { html, title: json.parse?.title ?? page.replace(/_/g, ' ') };
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
  }

  return null;
}

/**
 * Extracts wiki edition/chapter links from a Wikisource disambiguation or TOC page
 * when the root page itself has no body prose.
 */
export function extractWikisourceLinkedSubworks(html: string, rootTitle: string): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  const linkRe = /<a\s+[^>]*href="\/wiki\/([^"#?:]+)"[^>]*>/gi;
  let m: RegExpExecArray | null;

  while ((m = linkRe.exec(html)) !== null) {
    let target = '';
    try {
      target = decodeURIComponent(m[1]).trim();
    } catch {
      target = m[1].trim();
    }
    if (!target) continue;
    if (/^(?:Author|Portal|Wikisource|Wikipedia|Category|Special|Help|File|Translation):/i.test(target)) {
      continue;
    }
    if (/\/(?:index|preface|foreword|notes|appendix|glossary|title|cover|contents|illustrations|errata)$/i.test(target)) {
      continue;
    }
    if (target.replace(/_/g, ' ').toLowerCase() === rootTitle.replace(/_/g, ' ').toLowerCase()) {
      continue;
    }
    if (!seen.has(target)) {
      seen.add(target);
      candidates.push(target);
    }
  }

  return candidates.slice(0, 5);
}

export async function fetchAndCompileClassic(spec: LiveClassicSpec): Promise<CompiledBook | null> {
  const chapters: RawChapter[] = [];

  for (const entry of spec.pages) {
    const parsed = await fetchWikisourcePageHtml(entry.page);
    if (!parsed) continue;
    const paragraphs = extractWikisourceParagraphs(parsed.html);
    if (paragraphs.length >= 2) {
      chapters.push({
        title: entry.chapterTitle,
        paragraphs,
      });
    }
  }

  if (chapters.length === 0) return null;

  const manuscript: ParsedManuscript = {
    title: spec.title,
    author: spec.author,
    genre: spec.genre,
    blurb: spec.blurb,
    hasExplicitChapters: true,
    chapters,
  };

  const { book } = compileManuscript(manuscript, {
    id: spec.id,
    source: 'starter',
  });

  return book;
}
