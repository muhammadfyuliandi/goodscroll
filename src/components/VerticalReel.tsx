import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

interface VerticalReelProps {
  totalCount: number;
  activeIndex: number;
  jumpCommand?: { index: number; nonce: number };
  overscan?: number;
  getItemKey?: (index: number) => string;
  onActiveIndexChange: (index: number) => void;
  onUserScrollStart?: () => void;
  onCenterTap?: () => void;
  renderCard: (index: number, isActive: boolean) => ReactNode;
}

export function VerticalReel({
  totalCount,
  activeIndex,
  jumpCommand,
  overscan = 4,
  getItemKey,
  onActiveIndexChange,
  onUserScrollStart,
  onCenterTap,
  renderCard,
}: VerticalReelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800
  );

  // Refs prevent scroll-to-state feedback loops: normal user scrolling updates
  // `activeIndex` in parent state without EVER triggering programmatic `scrollTo`.
  const initialIndexRef = useRef(activeIndex);
  const lastReportedRef = useRef(activeIndex);
  const cardHeightRef = useRef(cardHeight);
  cardHeightRef.current = cardHeight;
  const totalCountRef = useRef(totalCount);
  totalCountRef.current = totalCount;

  const onActiveIndexChangeRef = useRef(onActiveIndexChange);
  onActiveIndexChangeRef.current = onActiveIndexChange;
  const onUserScrollStartRef = useRef(onUserScrollStart);
  onUserScrollStartRef.current = onUserScrollStart;

  const isProgrammaticScrollRef = useRef(false);
  const programmaticClearTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const lastHandledNonceRef = useRef<number>(jumpCommand?.nonce ?? 0);
  const didInitialAlignRef = useRef(false);
  const isTouchingRef = useRef(false);
  const hasSignaledGestureStartRef = useRef(false);
  const gestureOriginTopRef = useRef(0);
  const lastWidthRef = useRef(typeof window !== 'undefined' ? window.innerWidth : 0);

  const performProgrammaticScroll = useCallback(
    (targetIndex: number, height: number, behavior: ScrollBehavior = 'instant' as ScrollBehavior) => {
      const el = containerRef.current;
      if (!el || height <= 0 || totalCountRef.current <= 0) return;

      const clamped = Math.max(0, Math.min(totalCountRef.current - 1, targetIndex));
      const targetTop = clamped * height;

      isProgrammaticScrollRef.current = true;
      lastReportedRef.current = clamped;
      gestureOriginTopRef.current = targetTop;

      if (programmaticClearTimerRef.current !== null) {
        window.clearTimeout(programmaticClearTimerRef.current);
      }

      if (Math.abs(el.scrollTop - targetTop) > 1) {
        el.scrollTo({ top: targetTop, behavior });
      }

      programmaticClearTimerRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
        programmaticClearTimerRef.current = null;
      }, behavior === 'smooth' ? 420 : 150);
    },
    []
  );

  // Measure locked 100svh container height on mount & genuine orientation/width changes ONLY.
  // Never resizes slides during vertical mobile address-bar animations.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const h = el.clientHeight || window.innerHeight;
      const w = el.clientWidth || window.innerWidth;
      if (h <= 0) return;

      if (!didInitialAlignRef.current) {
        didInitialAlignRef.current = true;
        lastWidthRef.current = w;
        cardHeightRef.current = h;
        setCardHeight(h);
        performProgrammaticScroll(initialIndexRef.current, h);
        return;
      }

      const widthChanged = Math.abs(w - lastWidthRef.current) > 4;
      if (widthChanged && !isTouchingRef.current) {
        lastWidthRef.current = w;
        cardHeightRef.current = h;
        setCardHeight(h);
        performProgrammaticScroll(lastReportedRef.current, h);
      }
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [performProgrammaticScroll]);

  // Explicit user jump ONLY (chapter selection, scrubber release, highlight Jump ->, book switch).
  // Strictly gated by `jumpCommand.nonce` so state/cardHeight/totalCount updates NEVER reset scroll.
  useEffect(() => {
    if (!jumpCommand) return;
    if (jumpCommand.nonce === lastHandledNonceRef.current) return;

    lastHandledNonceRef.current = jumpCommand.nonce;
    const h = containerRef.current?.clientHeight || cardHeightRef.current;
    performProgrammaticScroll(jumpCommand.index, h);
  }, [jumpCommand, performProgrammaticScroll]);

  // Commit settled card index ONLY after scroll settles (`scrollend` + 120ms debounce fallback)
  const commitSettledIndex = useCallback(() => {
    const el = containerRef.current;
    const h = el?.clientHeight || cardHeightRef.current;
    if (!el || h <= 0 || totalCountRef.current <= 0) return;

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    hasSignaledGestureStartRef.current = false;
    gestureOriginTopRef.current = el.scrollTop;

    if (isProgrammaticScrollRef.current) {
      isProgrammaticScrollRef.current = false;
      return;
    }

    const nextIndex = Math.max(
      0,
      Math.min(totalCountRef.current - 1, Math.round(el.scrollTop / h))
    );

    if (nextIndex !== lastReportedRef.current) {
      lastReportedRef.current = nextIndex;
      onActiveIndexChangeRef.current(nextIndex);
    }
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    if (!isProgrammaticScrollRef.current && !hasSignaledGestureStartRef.current) {
      if (Math.abs(el.scrollTop - gestureOriginTopRef.current) > 12) {
        hasSignaledGestureStartRef.current = true;
        onUserScrollStartRef.current?.();
      }
    }

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(commitSettledIndex, 120);
  }, [commitSettledIndex]);

  // Native `scrollend` listener for instant post-snap commit where supported
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onScrollEnd = () => {
      commitSettledIndex();
    };

    el.addEventListener('scrollend', onScrollEnd, { passive: true });
    return () => {
      el.removeEventListener('scrollend', onScrollEnd);
    };
  }, [commitSettledIndex]);

  // Keyboard navigation for desktop ergonomics
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const h = containerRef.current?.clientHeight || cardHeightRef.current;
      if (h <= 0 || totalCountRef.current <= 0) return;

      if (event.key === 'ArrowDown' || event.key === 'j' || event.key === ' ') {
        event.preventDefault();
        const next = Math.min(totalCountRef.current - 1, lastReportedRef.current + 1);
        if (next !== lastReportedRef.current) {
          performProgrammaticScroll(next, h, 'smooth');
          onActiveIndexChangeRef.current(next);
        }
      } else if (event.key === 'ArrowUp' || event.key === 'k') {
        event.preventDefault();
        const prev = Math.max(0, lastReportedRef.current - 1);
        if (prev !== lastReportedRef.current) {
          performProgrammaticScroll(prev, h, 'smooth');
          onActiveIndexChangeRef.current(prev);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [performProgrammaticScroll]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      if (programmaticClearTimerRef.current !== null) {
        window.clearTimeout(programmaticClearTimerRef.current);
      }
    };
  }, []);

  const handleContainerClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const selection = window.getSelection();
      if (selection && selection.toString().trim().length > 0) return;
      const target = event.target as HTMLElement;
      if (target.closest('button, a, input, textarea, [role="dialog"]')) return;
      onCenterTap?.();
    },
    [onCenterTap]
  );

  // Windowed rendering anchored to exact `cardHeight` slots — scrolling back up never shifts offset
  const startIndex = Math.max(0, activeIndex - overscan);
  const endIndex = Math.min(totalCount - 1, activeIndex + overscan);
  const totalTrackHeight = totalCount * cardHeight;

  const visibleIndices: number[] = [];
  for (let i = startIndex; i <= endIndex; i += 1) {
    visibleIndices.push(i);
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      onTouchStart={() => {
        isTouchingRef.current = true;
      }}
      onTouchEnd={() => {
        isTouchingRef.current = false;
      }}
      onTouchCancel={() => {
        isTouchingRef.current = false;
      }}
      onClick={handleContainerClick}
      className="folio-reel"
      role="feed"
      aria-label="Vertical book stream"
    >
      <div
        className="relative w-full"
        style={{ height: `${totalTrackHeight}px` }}
      >
        {visibleIndices.map((index) => (
          <div
            key={getItemKey ? getItemKey(index) : `slot-${index}`}
            className="folio-snap-slot"
            style={{
              top: `${index * cardHeight}px`,
              height: `${cardHeight}px`,
            }}
          >
            {renderCard(index, index === activeIndex)}
          </div>
        ))}
      </div>
    </div>
  );
}
