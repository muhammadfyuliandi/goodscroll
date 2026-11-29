import type {
  CardBeatType,
  CompiledBook,
  CompileResult,
  ParsedManuscript,
} from '@/types/folio';
import { generateBookPalette } from '@/engine/palette';
import { paceBookChapters } from '@/engine/cardPacer';
import { parseTextManuscript, type TextParseOptions } from '@/engine/textParser';
import { normalizeCoverImageDataUrl, parseEpubArchive } from '@/engine/epubParser';
import { parseMobiArchive } from '@/engine/mobiParser';

export function slugifyBookId(title: string, author: string, suffix?: string): string {
  const base = `${title}-${author}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return suffix ? `${base}-${suffix}` : base || 'book';
}

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function compileManuscript(
  manuscript: ParsedManuscript,
  options: {
    id?: string;
    source: 'starter' | 'imported' | 'remote' | 'pasted';
    addedAt?: number;
  }
): CompileResult {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const bookId = options.id || slugifyBookId(manuscript.title, manuscript.author);
  const { chapters, cards, totalWords, tocMode } = paceBookChapters(bookId, manuscript.chapters, {
    hasExplicitChapters: manuscript.hasExplicitChapters,
  });
  const palette = generateBookPalette(manuscript.title, manuscript.author, manuscript.genre);

  const beatDistribution: Record<CardBeatType, number> = {
    opener: 0,
    hook: 0,
    dialogue: 0,
    pullquote: 0,
    narrative: 0,
    cliffhanger: 0,
  };
  for (const card of cards) {
    beatDistribution[card.beat] += 1;
  }

  const book: CompiledBook = {
    id: bookId,
    title: manuscript.title,
    author: manuscript.author,
    genre: manuscript.genre,
    blurb: manuscript.blurb,
    source: options.source,
    addedAt: options.addedAt ?? Date.now(),
    palette,
    coverImageDataUrl: manuscript.coverImageDataUrl,
    tocMode,
    chapters,
    cards,
    totalWords,
    estimatedMinutes: Math.max(1, Math.round(totalWords / 220)),
  };

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    book,
    telemetry: {
      chapterCount: chapters.length,
      cardCount: cards.length,
      totalWords,
      compileMs: Math.max(1, Math.round(end - start)),
      beatDistribution,
    },
  };
}

export function compileTextBook(
  rawText: string,
  options: TextParseOptions & {
    id?: string;
    source?: 'starter' | 'imported' | 'remote' | 'pasted';
    coverImageDataUrl?: string;
  } = {}
): CompileResult {
  const manuscript = parseTextManuscript(rawText, options);
  if (options.coverImageDataUrl) {
    manuscript.coverImageDataUrl = options.coverImageDataUrl;
  }
  return compileManuscript(manuscript, {
    id: options.id,
    source: options.source ?? 'imported',
  });
}

export function compileEpubBook(
  buffer: ArrayBuffer | Uint8Array,
  filename: string,
  options: { id?: string; source?: 'starter' | 'imported' | 'remote' | 'pasted' } = {}
): CompileResult {
  const manuscript = parseEpubArchive(buffer, filename);
  return compileManuscript(manuscript, {
    id: options.id,
    source: options.source ?? 'imported',
  });
}

export function compileMobiBook(
  buffer: ArrayBuffer | Uint8Array,
  filename: string,
  options: { id?: string; source?: 'starter' | 'imported' | 'remote' | 'pasted' } = {}
): CompileResult {
  const manuscript = parseMobiArchive(buffer, fileNameOrDefault(filename));
  return compileManuscript(manuscript, {
    id: options.id,
    source: options.source ?? 'imported',
  });
}

function fileNameOrDefault(filename: string): string {
  return filename || 'book.mobi';
}

export async function compileUploadedFile(file: File): Promise<CompileResult> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 25 MB limit. Please choose a smaller EPUB, TXT, or MD file.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const uniqueSuffix = Date.now().toString(36).slice(-4);

  if (ext === 'epub') {
    const buffer = await file.arrayBuffer();
    const manuscript = parseEpubArchive(buffer, file.name);
    if (manuscript.coverImageDataUrl) {
      manuscript.coverImageDataUrl = await normalizeCoverImageDataUrl(manuscript.coverImageDataUrl);
    }
    return compileManuscript(manuscript, {
      id: slugifyBookId(manuscript.title, manuscript.author, uniqueSuffix),
      source: 'imported',
    });
  }

  if (ext === 'mobi' || ext === 'prc') {
    const buffer = await file.arrayBuffer();
    const manuscript = parseMobiArchive(buffer, file.name);
    return compileManuscript(manuscript, {
      id: slugifyBookId(manuscript.title, manuscript.author, uniqueSuffix),
      source: 'imported',
    });
  }

  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    const text = await file.text();
    const manuscript = parseTextManuscript(text, { filename: file.name });
    return compileManuscript(manuscript, {
      id: slugifyBookId(manuscript.title, manuscript.author, uniqueSuffix),
      source: 'imported',
    });
  }

  throw new Error(
    `Unsupported file format ".${ext}". Goodscroll supports reflowable .epub, .txt, and .md files.`
  );
}
