import { ArrowRight, Bookmark, Share2 } from 'lucide-react';
import type { CompiledBook, StoryCard } from '@/types/folio';
import type { ShareCardMode } from '@/utils/shareCardRenderer';
import { BookCover } from '@/components/BookCover';

interface ReadBottomDockProps {
  book: CompiledBook;
  card: StoryCard;
  isSaved: boolean;
  onOpenChapters: () => void;
  onOpenAppearance: () => void;
  onToggleSave: (book: CompiledBook, card: StoryCard) => void;
  onShareCard: (book: CompiledBook, card: StoryCard, shareMode: ShareCardMode) => void;
}

export function ReadBottomDock({
  book,
  card,
  isSaved,
  onOpenChapters,
  onOpenAppearance,
  onToggleSave,
  onShareCard,
}: ReadBottomDockProps) {
  const chapter = book.chapters[card.chapterIndex];
  const chapterTotal = Math.max(1, chapter?.cardCount ?? 1);
  const chapterPos = Math.min(chapterTotal, card.chapterCardIndex + 1);
  const chapterProgressPercent = Math.round((chapterPos / chapterTotal) * 100);

  const cleanAuthor =
    book.author && book.author.trim().toLowerCase() !== 'unknown author'
      ? book.author.trim()
      : null;

  const isSectionsBook =
    book.tocMode === 'sections' ||
    (book.chapters.length === 1 && book.chapters[0]?.title === 'Opening');
  const tocButtonLabel = isSectionsBook ? 'Contents' : 'Chapters';

  return (
    <>
      {/* Soft, seamless bottom gradient fade so scrolling text dissolves cleanly behind the fixed dock */}
      <div
        className="fixed bottom-0 inset-x-0 h-[148px] pointer-events-none z-20"
        style={{
          background:
            'linear-gradient(to bottom, transparent 0%, var(--bg-canvas) 66%, var(--bg-canvas) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Rock-solid fixed floating book dock outside the scroll-snap items */}
      <div
        className="fixed inset-x-3 sm:inset-x-6 z-30 flex justify-center pointer-events-none"
        style={{ bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}
      >
        <div
          className="flow-dock-surface pointer-events-auto relative overflow-hidden w-full max-w-[520px] rounded-[26px] p-2 flex items-center justify-between gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Razor-thin 2px warm amber chapter progress bar pinned cleanly along the top edge of the dock */}
          <div
            className="absolute top-0 inset-x-[20px] h-[2px] rounded-full overflow-hidden pointer-events-none"
            style={{ backgroundColor: 'var(--hairline)' }}
            aria-label={`Chapter progress ${chapterProgressPercent}%`}
          >
            <div
              className="h-full rounded-full transition-all duration-300 ease-out"
              style={{
                width: `${Math.max(4, chapterProgressPercent)}%`,
                backgroundColor: '#D97736',
              }}
            />
          </div>

          <button
            type="button"
            onClick={onOpenChapters}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
          >
            <BookCover book={book} size="xs" />
            <div className="min-w-0 flex-1">
              <p className="font-ui text-[13.5px] font-semibold leading-tight text-[var(--ink-primary)] truncate group-hover:opacity-80 transition-opacity">
                {book.title}
              </p>
              <div className="flex items-center gap-1 mt-0.5 font-ui text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                {cleanAuthor ? (
                  <>
                    <span className="truncate">{cleanAuthor}</span>
                    <span className="shrink-0 opacity-45">·</span>
                    <span className="shrink-0 tabular-nums">
                      {card.cardIndex + 1}/{book.cards.length}
                    </span>
                  </>
                ) : (
                  <span className="tabular-nums">
                    Card {card.cardIndex + 1} of {book.cards.length}
                  </span>
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenAppearance}
              aria-label="Typography and theme"
              className="w-9 h-10 rounded-full flex items-center justify-center font-editorial text-[14.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors active:scale-92 cursor-pointer"
            >
              Aa
            </button>

            <button
              type="button"
              onClick={() => onShareCard(book, card, 'quote')}
              aria-label="Share highlight card"
              className="w-9 h-10 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors active:scale-92 cursor-pointer"
            >
              <Share2 className="w-[16.5px] h-[16.5px]" strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(book, card)}
              aria-label={isSaved ? 'Remove highlight' : 'Save highlight'}
              className="w-9 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-92 cursor-pointer"
              style={{
                color: isSaved ? '#D97736' : 'var(--ink-secondary)',
              }}
            >
              <Bookmark
                className="w-[16.5px] h-[16.5px]"
                fill={isSaved ? 'currentColor' : 'none'}
                strokeWidth={1.85}
              />
            </button>

            <button
              type="button"
              onClick={onOpenChapters}
              className="ml-0.5 h-[40px] px-3.5 rounded-full font-ui text-[12.5px] font-medium flex items-center gap-1 transition-transform duration-150 active:scale-95 cursor-pointer"
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-ink)',
              }}
            >
              <span>{tocButtonLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
