import { useRef, useState } from 'react';
import { Bookmark, Quote, Share2 } from 'lucide-react';
import type { CompiledBook, ReaderSettings, StoryCard } from '@/types/folio';
import type { ShareCardMode } from '@/utils/shareCardRenderer';

interface StoryCardViewProps {
  book: CompiledBook;
  card: StoryCard;
  settings: ReaderSettings;
  mode?: 'read';
  isActive: boolean;
  isSaved: boolean;
  isLastInBook?: boolean;
  isResurfacedHighlight?: boolean;
  showHighlightHint?: boolean;
  nextChapterTitle?: string;
  onToggleSave?: (book: CompiledBook, card: StoryCard) => void;
  onShareCard?: (book: CompiledBook, card: StoryCard, shareMode: ShareCardMode) => void;
}

const FONT_SCALE_BODY: Record<number, string> = {
  1: 'text-[16.5px] leading-[1.64]',
  2: 'text-[18px] leading-[1.62]',
  3: 'text-[19.5px] leading-[1.6]',
  4: 'text-[21.5px] leading-[1.56]',
  5: 'text-[24px] leading-[1.5]',
};

const FONT_SCALE_PULLQUOTE: Record<number, string> = {
  1: 'text-[22px] leading-[1.36]',
  2: 'text-[25px] leading-[1.34]',
  3: 'text-[28px] leading-[1.3]',
  4: 'text-[31px] leading-[1.27]',
  5: 'text-[34px] leading-[1.24]',
};

export function StoryCardView({
  book,
  card,
  settings,
  isActive,
  isSaved,
  isLastInBook = false,
  isResurfacedHighlight = false,
  showHighlightHint = false,
  nextChapterTitle,
  onToggleSave,
  onShareCard,
}: StoryCardViewProps) {
  const [highlightFlashKey, setHighlightFlashKey] = useState(0);
  const lastTapRef = useRef(0);

  const fontClass = settings.fontFamily === 'serif' ? 'font-editorial' : 'font-ui';
  const bodySizeClass = FONT_SCALE_BODY[settings.fontSize] ?? FONT_SCALE_BODY[3];
  const pullSizeClass = FONT_SCALE_PULLQUOTE[settings.fontSize] ?? FONT_SCALE_PULLQUOTE[3];

  const chapter = book.chapters[card.chapterIndex];
  const chapterEndIdx = chapter ? chapter.startCardIndex + chapter.cardCount : book.cards.length;
  const remainingChapterWords = book.cards
    .slice(card.cardIndex, chapterEndIdx)
    .reduce((acc, c) => acc + c.wordCount, 0);
  const chapterMinsLeft = Math.max(1, Math.round(remainingChapterWords / 220));
  const normalizedChapterTitle =
    card.chapterTitle === 'Opening' ? 'Section 1' : card.chapterTitle;
  const activeStructureLabel = card.partTitle
    ? `${card.partTitle} · ${normalizedChapterTitle}`
    : normalizedChapterTitle;

  const glowStyle = settings.ambientGlow
    ? {
        backgroundImage: `radial-gradient(ellipse 92% 46% at 50% 14%, hsla(${book.palette.accentHue}, 54%, 52%, calc(var(--glow-opacity) * 1.15)), transparent 70%), radial-gradient(ellipse 80% 40% at 50% 92%, hsla(${book.palette.accentHue}, 46%, 46%, calc(var(--glow-opacity) * 0.9)), transparent 72%)`,
      }
    : undefined;

  const handleDoubleTapCheck = (event: React.MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input')) return;

    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      lastTapRef.current = 0;
      if (!isSaved) {
        onToggleSave?.(book, card);
      }
      setHighlightFlashKey((k) => k + 1);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(25);
      }
    } else {
      lastTapRef.current = now;
    }
  };

  return (
    <article
      className="folio-snap-card flex flex-col items-center justify-center px-6 sm:px-10 select-text"
      style={glowStyle}
      onClick={handleDoubleTapCheck}
      aria-label={`${book.title} — ${card.chapterTitle}`}
    >
      {/* Quiet Double-Tap Frosted-Glass Bookmark Bloom */}
      {highlightFlashKey > 0 && (
        <div
          key={`bloom-${highlightFlashKey}`}
          className="animate-folio-bloom fixed inset-0 z-40 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div className="liquid-glass-strong w-20 h-20 rounded-full flex items-center justify-center">
            <Bookmark
              className="w-8 h-8"
              style={{ color: '#D97745' }}
              fill="currentColor"
              strokeWidth={1.6}
            />
          </div>
        </div>
      )}

      <div
        className="folio-card-content w-full max-w-[520px] flex flex-col justify-center relative z-10"
        data-active={isActive ? 'true' : 'false'}
        style={{
          paddingTop: '64px',
          paddingBottom: '122px',
        }}
      >
        <div
          key={highlightFlashKey > 0 ? `flash-${highlightFlashKey}` : 'steady'}
          className={`rounded-[20px] px-3 py-2 -mx-3 transition-colors ${
            highlightFlashKey > 0 ? 'animate-amber-flash' : ''
          }`}
        >
          {/* Quiet Pace Metadata Line (e.g., PART 1 · 3 MIN LEFT) */}
          <div className="mb-4 flex items-center justify-between gap-2">
            {isResurfacedHighlight ? (
              <span className="inline-flex items-center gap-1.5 font-ui text-[11px] font-semibold tracking-[0.16em] uppercase text-[#D97745]">
                <Quote className="w-3.5 h-3.5" />
                <span>Resurfaced Highlight</span>
              </span>
            ) : (
              <div
                className="min-w-0 flex items-center gap-1.5 font-ui text-[10.5px] font-semibold tracking-[0.16em] uppercase"
                style={{ color: card.beat === 'opener' ? book.palette.accentHex : 'var(--ink-muted)' }}
              >
                <span className="truncate">{activeStructureLabel}</span>
                <span className="shrink-0">· {chapterMinsLeft} min left</span>
              </div>
            )}

            {isSaved && (
              <span className="inline-flex items-center gap-1 font-ui text-[10.5px] font-medium tracking-[0.06em] uppercase text-[#D97745]">
                <Bookmark className="w-3 h-3" fill="currentColor" />
                <span>Highlighted</span>
              </span>
            )}
          </div>

          {/* BEAT 1: CHAPTER OPENER */}
          {card.beat === 'opener' && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <h2 className="font-editorial text-[28px] sm:text-[32px] leading-[1.15] tracking-[-0.02em] font-medium text-[var(--ink-primary)]">
                  {normalizedChapterTitle}
                </h2>
                <div
                  className="w-9 h-[1.5px] rounded-full"
                  style={{ backgroundColor: book.palette.accentHex, opacity: 0.7 }}
                />
              </div>

              <div className="space-y-4">
                {card.paragraphs.map((para, idx) => (
                  <p
                    key={idx}
                    className={`${fontClass} ${bodySizeClass} ${idx === 0 ? 'folio-dropcap' : ''} text-[var(--ink-primary)] tracking-[-0.005em]`}
                  >
                    {para}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* BEAT 2: PULL-QUOTE / RESONANT EXHALE */}
          {card.beat === 'pullquote' && (
            <div className="py-3 text-center space-y-5">
              <div
                className="mx-auto w-7 h-[1.5px] rounded-full"
                style={{ backgroundColor: book.palette.accentHex, opacity: 0.55 }}
              />
              <blockquote
                className={`font-editorial italic ${pullSizeClass} tracking-[-0.015em] text-[var(--ink-primary)] px-1`}
              >
                {card.paragraphs[0]}
              </blockquote>
              <p className="font-ui text-[11.5px] tracking-[0.12em] uppercase text-[var(--ink-muted)]">
                {isResurfacedHighlight ? `${book.title} · ${book.author}` : card.chapterTitle}
              </p>
            </div>
          )}

          {/* BEAT 3: DIALOGUE EXCHANGE */}
          {card.beat === 'dialogue' && (
            <div className="space-y-4">
              <div className="space-y-4 pl-3.5 border-l-[1.5px]" style={{ borderColor: 'var(--hairline)' }}>
                {card.paragraphs.map((line, idx) => (
                  <p
                    key={idx}
                    className={`${fontClass} ${bodySizeClass} text-[var(--ink-primary)] tracking-[-0.005em]`}
                  >
                    {line}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* BEAT 4 & 5: HOOK & BALANCED NARRATIVE */}
          {(card.beat === 'hook' || card.beat === 'narrative') && (
            <div className="space-y-4">
              {card.paragraphs.map((para, idx) => (
                <p
                  key={idx}
                  className={`${fontClass} ${bodySizeClass} text-[var(--ink-primary)] tracking-[-0.005em]`}
                >
                  {para}
                </p>
              ))}
            </div>
          )}

          {/* BEAT 6: CLIFFHANGER / CHAPTER TURN / FINISHED BOOK */}
          {card.beat === 'cliffhanger' && (
            <div className="space-y-5">
              <div className="space-y-4">
                {card.paragraphs.map((para, idx) => (
                  <p
                    key={idx}
                    className={`${fontClass} ${bodySizeClass} text-[var(--ink-primary)] tracking-[-0.005em]`}
                  >
                    {para}
                  </p>
                ))}
              </div>

              <div className="pt-3 flex flex-col items-center gap-3 text-center">
                <div className="flex items-center gap-3 text-[var(--ink-muted)]">
                  <span className="w-8 h-[1px] bg-[var(--hairline)]" />
                  <span className="font-editorial text-sm opacity-75">✦</span>
                  <span className="w-8 h-[1px] bg-[var(--hairline)]" />
                </div>

                {isLastInBook ? (
                  <div className="space-y-3 pt-1">
                    <p className="font-editorial text-[18px] text-[var(--ink-primary)]">
                      Finished · {book.title}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onShareCard?.(book, card, 'finished');
                      }}
                      className="liquid-glass h-9 px-4 rounded-full font-ui text-[13px] font-medium text-[var(--ink-primary)] inline-flex items-center gap-2 transition-transform active:scale-95 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share Finished Book</span>
                    </button>
                  </div>
                ) : (
                  <p className="font-ui text-[12px] tracking-[0.04em] text-[var(--ink-secondary)]">
                    {nextChapterTitle ? `Next: ${nextChapterTitle}` : 'Next chapter awaits'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* One-Time Subtle Double-Tap Highlight Hint on Card 1 */}
        {showHighlightHint && isActive && !isSaved && (
          <p className="mt-5 text-center font-ui text-[11.5px] tracking-[0.03em] text-[var(--ink-muted)] animate-folio-sheet">
            Double-tap any passage to highlight
          </p>
        )}
      </div>
    </article>
  );
}
