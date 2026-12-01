import { X } from 'lucide-react';
import type { BookChapter, CompiledBook, TocMode } from '@/types/folio';

interface ChapterSheetProps {
  open: boolean;
  book: CompiledBook | null;
  activeChapterIndex: number;
  onSelectChapter: (startCardIndex: number) => void;
  onClose: () => void;
}

function resolveBookTocMode(book: CompiledBook): TocMode {
  if (book.tocMode) return book.tocMode;
  if (book.chapters.some((ch) => Boolean(ch.partTitle))) return 'parts-and-chapters';
  if (book.chapters.length === 1 && book.chapters[0]?.title === 'Opening') return 'sections';
  return 'chapters';
}

export function ChapterSheet({
  open,
  book,
  activeChapterIndex,
  onSelectChapter,
  onClose,
}: ChapterSheetProps) {
  if (!open || !book) return null;

  const tocMode = resolveBookTocMode(book);
  const countUnit =
    tocMode === 'sections'
      ? book.chapters.length === 1
        ? 'section'
        : 'sections'
      : book.chapters.length === 1
        ? 'chapter'
        : 'chapters';

  // Build render items with non-clickable Part headers when book has 2-level hierarchy
  const renderRows: Array<
    | { type: 'part'; key: string; title: string }
    | { type: 'chapter'; chapter: BookChapter; indented: boolean }
  > = [];

  let lastPart: string | undefined;
  for (const chapter of book.chapters) {
    if (tocMode === 'parts-and-chapters' && chapter.partTitle && chapter.partTitle !== lastPart) {
      lastPart = chapter.partTitle;
      renderRows.push({
        type: 'part',
        key: `part-${chapter.index}-${chapter.partTitle}`,
        title: chapter.partTitle,
      });
    }
    renderRows.push({
      type: 'chapter',
      chapter,
      indented: tocMode === 'parts-and-chapters' && Boolean(chapter.partTitle),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/25 backdrop-blur-[2px]"
      style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Table of Contents"
    >
      <div
        className="liquid-glass-strong animate-folio-sheet w-full max-w-[440px] max-h-[75dvh] rounded-[28px] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-4 flex items-center justify-between border-b"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <div className="min-w-0 pr-3">
            <h2 className="font-ui text-[16px] font-semibold text-[var(--ink-primary)] truncate">
              {book.title}
            </h2>
            <p className="font-ui text-[12.5px] text-[var(--ink-secondary)] mt-0.5">
              {book.chapters.length} {countUnit} · {book.cards.length} paced cards
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contents"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-2.5 space-y-0.5">
          {renderRows.map((row) => {
            if (row.type === 'part') {
              return (
                <div
                  key={row.key}
                  role="presentation"
                  className="px-3.5 pt-3.5 pb-1 font-ui text-[11.5px] font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)] select-none"
                >
                  {row.title}
                </div>
              );
            }

            const { chapter, indented } = row;
            const isCurrent = chapter.index === activeChapterIndex;
            const displayLabel =
              tocMode === 'sections' && chapter.title === 'Opening'
                ? 'Section 1'
                : chapter.title;

            return (
              <button
                key={chapter.index}
                type="button"
                onClick={() => onSelectChapter(chapter.startCardIndex)}
                className={`w-full ${
                  indented ? 'pl-6 pr-3.5 py-2.5' : 'px-3.5 py-3'
                } rounded-[16px] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer`}
                style={{
                  backgroundColor: isCurrent ? 'var(--bg-elevated)' : 'transparent',
                }}
              >
                <div className="min-w-0">
                  <p
                    className={`font-editorial text-[16px] leading-snug truncate ${
                      isCurrent ? 'font-semibold' : 'font-normal'
                    }`}
                    style={{
                      color: isCurrent ? book.palette.accentHex : 'var(--ink-primary)',
                    }}
                  >
                    {displayLabel}
                  </p>
                  <p className="font-ui text-[12px] text-[var(--ink-muted)] mt-0.5">
                    {chapter.cardCount} {chapter.cardCount === 1 ? 'card' : 'cards'}
                  </p>
                </div>
                {isCurrent && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: book.palette.accentHex }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
