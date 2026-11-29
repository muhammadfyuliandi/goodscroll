export type CardBeatType =
  | 'opener'
  | 'hook'
  | 'dialogue'
  | 'pullquote'
  | 'narrative'
  | 'cliffhanger';

export type TocMode = 'chapters' | 'parts-and-chapters' | 'sections';

export interface StoryCard {
  id: string;
  bookId: string;
  chapterIndex: number;
  chapterTitle: string;
  partTitle?: string;
  cardIndex: number;
  chapterCardIndex: number;
  beat: CardBeatType;
  paragraphs: string[];
  wordCount: number;
  estimatedSeconds: number;
  hookScore: number;
}

export interface BookChapter {
  index: number;
  title: string;
  partTitle?: string;
  startCardIndex: number;
  cardCount: number;
}

export interface BookPalette {
  accentHue: number;
  accentHex: string;
  coverBg: string;
  coverInk: string;
  coverStyle: 'classic' | 'modern' | 'minimal' | 'editorial';
}

export interface CompiledBook {
  id: string;
  title: string;
  author: string;
  genre: string;
  blurb: string;
  source: 'starter' | 'imported' | 'remote' | 'pasted';
  addedAt: number;
  palette: BookPalette;
  coverImageDataUrl?: string;
  tocMode?: TocMode;
  chapters: BookChapter[];
  cards: StoryCard[];
  totalWords: number;
  estimatedMinutes: number;
}

export interface RawChapter {
  title: string;
  partTitle?: string;
  paragraphs: string[];
}

export interface ParsedManuscript {
  title: string;
  author: string;
  genre: string;
  blurb: string;
  coverImageDataUrl?: string;
  hasExplicitChapters?: boolean;
  chapters: RawChapter[];
}

export interface CompileTelemetry {
  chapterCount: number;
  cardCount: number;
  totalWords: number;
  compileMs: number;
  beatDistribution: Record<CardBeatType, number>;
}

export interface CompileResult {
  book: CompiledBook;
  telemetry: CompileTelemetry;
}

export type ReadingTheme = 'paper' | 'light' | 'sepia' | 'oled';
export type FontFamilyMode = 'serif' | 'sans';

export interface ReaderSettings {
  theme: ReadingTheme;
  fontSize: number; // 1..5
  fontFamily: FontFamilyMode;
  ambientGlow: boolean;
}

export interface ReadingProgress {
  bookId: string;
  cardIndex: number;
  percent: number;
  updatedAt: number;
}

export interface SavedCardEntry {
  id: string; // `${bookId}:${cardId}`
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  cardId: string;
  cardIndex: number;
  chapterTitle: string;
  beat: CardBeatType;
  paragraphs: string[];
  accentHex: string;
  savedAt: number;
}

export interface RitualState {
  dailyGoal: number;
  dailyCounts: Record<string, number>;   // YYYY-MM-DD -> cards read
  dailyMinutes: Record<string, number>;  // YYYY-MM-DD -> minutes read
  currentStreak: number;
  longestStreak: number;
  updatedAt: number;
}

export type AppViewMode = 'read' | 'library' | 'ritual' | 'about' | 'privacy' | 'terms';
