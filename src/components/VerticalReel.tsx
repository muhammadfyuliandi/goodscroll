import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
  type TransitionEvent as ReactTransitionEvent,
} from 'react';
import {
  PAGER_SETTLE_TIMEOUT_MS,
  PAGER_SETTLE_TRANSITION,
  applyRubberBandDrag,
  buildSlotTransform,
  clampCardIndex,
  classifyGestureAxis,
  getMountedSlots,
  resolveKeyboardStep,
  resolveSwipeCommit,
  resolveWheelStep,
  type GestureAxis,
  type PagerDirection,
} from '@/components/verticalPagerLogic';

interface VerticalReelProps {
  totalCount: number;
  activeIndex: number;
  jumpCommand?: { index: number; nonce: number };
  getItemKey?: (index: number) => string;
  onActiveIndexChange: (index: number) => void;
  onUserScrollStart?: () => void;
  onCenterTap?: () => void;
  renderCard: (index: number, isActive: boolean) => ReactNode;
}

const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, [role="dialog"]';

interface TouchGestureState {
  active: boolean;
  startX: number;
  startY: number;
  startTime: number;
  currentY: number;
  lastY: number;
  lastTime: number;
  velocityPxPerMs: number;
  axis: GestureAxis;
  signaledScrollStart: boolean;
}

function createIdleTouchState(): TouchGestureState {
  return {
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    currentY: 0,
    lastY: 0,
    lastTime: 0,
    velocityPxPerMs: 0,
    axis: 'undecided',
    signaledScrollStart: false,
  };
}

export function VerticalReel({
  totalCount,
  activeIndex,
  jumpCommand,
  getItemKey,
  onActiveIndexChange,
  onUserScrollStart,
  onCenterTap,
  renderCard,
}: VerticalReelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slotNodesRef = useRef<Map<number, HTMLDivElement>>(new Map());

  const [displayIndex, setDisplayIndex] = useState<number>(() =>
    clampCardIndex(activeIndex, totalCount)
  );

  const displayIndexRef = useRef(displayIndex);
  displayIndexRef.current = displayIndex;
  const totalCountRef = useRef(totalCount);
  totalCountRef.current = totalCount;

  const onActiveIndexChangeRef = useRef(onActiveIndexChange);
  onActiveIndexChangeRef.current = onActiveIndexChange;
  const onUserScrollStartRef = useRef(onUserScrollStart);
  onUserScrollStartRef.current = onUserScrollStart;

  const dragYRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const pendingDirectionRef = useRef<PagerDirection>(0);
  const settleTimerRef = useRef<number | null>(null);
  const lastWheelTimeRef = useRef(0);
  const lastHandledNonceRef = useRef<number>(jumpCommand?.nonce ?? 0);
  const touchRef = useRef<TouchGestureState>(createIdleTouchState());
  const suppressClickUntilRef = useRef(0);

  const getViewportHeight = useCallback((): number => {
    const el = containerRef.current;
    if (el && el.clientHeight > 0) return el.clientHeight;
    return typeof window !== 'undefined' ? window.innerHeight || 800 : 800;
  }, []);

  const applySlotStyles = useCallback((dragY: number, animated: boolean) => {
    dragYRef.current = dragY;
    isAnimatingRef.current = animated;
    const transitionValue = animated ? PAGER_SETTLE_TRANSITION : 'none';
    const current = displayIndexRef.current;

    for (const offset of [-1, 0, 1] as const) {
      const node = slotNodesRef.current.get(current + offset);
      if (!node) continue;
      node.style.transition = transitionValue;
      node.style.transform = buildSlotTransform(offset, dragY);
    }
  }, []);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const finishSettle = useCallback(() => {
    clearSettleTimer();
    const direction = pendingDirectionRef.current;
    pendingDirectionRef.current = 0;

    if (direction !== 0) {
      const nextIndex = clampCardIndex(
        displayIndexRef.current + direction,
        totalCountRef.current
      );
      dragYRef.current = 0;
      isAnimatingRef.current = false;

      if (nextIndex !== displayIndexRef.current) {
        displayIndexRef.current = nextIndex;
        setDisplayIndex(nextIndex);
        onActiveIndexChangeRef.current(nextIndex);
        return;
      }
    }

    applySlotStyles(0, false);
  }, [applySlotStyles, clearSettleTimer]);

  const startSettleAnimation = useCallback(
    (direction: PagerDirection, forceReflow: boolean = false) => {
      clearSettleTimer();
      const viewportHeight = getViewportHeight();
      const targetDragY =
        direction === 1 ? -viewportHeight : direction === -1 ? viewportHeight : 0;

      pendingDirectionRef.current = direction;

      // If already at the exact target position, commit immediately without waiting for transitionend
      if (Math.abs(dragYRef.current - targetDragY) < 1) {
        finishSettle();
        return;
      }

      if (forceReflow && containerRef.current) {
        void containerRef.current.offsetHeight;
      }

      applySlotStyles(targetDragY, true);

      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        finishSettle();
      }, PAGER_SETTLE_TIMEOUT_MS);
    },
    [applySlotStyles, clearSettleTimer, finishSettle, getViewportHeight]
  );

  // Immediately reset transforms to 0 with transition:none in the exact same commit frame
  // whenever displayIndex changes so newly settled cards never flicker.
  useLayoutEffect(() => {
    if (!isAnimatingRef.current && dragYRef.current === 0) {
      applySlotStyles(0, false);
    }
  }, [displayIndex, applySlotStyles]);

  // Lock html/body overscroll-behavior-y: none while mounted in Read view
  // so swiping down on Card 0 never triggers Chrome/Safari pull-to-refresh.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('folio-read-lock');
    return () => {
      root.classList.remove('folio-read-lock');
    };
  }, []);

  // Explicit programmatic jump (Chapters ->, Highlights -> Jump, Library switch).
  // Immediately resets any in-flight drag or settle transition.
  useEffect(() => {
    if (!jumpCommand) return;
    if (jumpCommand.nonce === lastHandledNonceRef.current) return;

    lastHandledNonceRef.current = jumpCommand.nonce;
    clearSettleTimer();
    pendingDirectionRef.current = 0;
    touchRef.current = createIdleTouchState();
    applySlotStyles(0, false);

    const clamped = clampCardIndex(jumpCommand.index, totalCountRef.current);
    displayIndexRef.current = clamped;
    setDisplayIndex(clamped);
  }, [jumpCommand, applySlotStyles, clearSettleTimer]);

  // Sync external activeIndex changes when idle
  useEffect(() => {
    if (isAnimatingRef.current || touchRef.current.axis === 'vertical') return;
    const clamped = clampCardIndex(activeIndex, totalCount);
    if (clamped !== displayIndexRef.current) {
      displayIndexRef.current = clamped;
      applySlotStyles(0, false);
      setDisplayIndex(clamped);
    }
  }, [activeIndex, totalCount, applySlotStyles]);

  // Touch Start (React handler) — never calls preventDefault so taps/double-taps stay native
  const handleTouchStart = useCallback(
    (event: ReactTouchEvent<HTMLDivElement>) => {
      if (event.touches.length !== 1) {
        touchRef.current = createIdleTouchState();
        return;
      }

      const target = event.target as HTMLElement | null;
      if (target && target.closest(INTERACTIVE_SELECTOR)) {
        touchRef.current = createIdleTouchState();
        return;
      }

      const touch = event.touches[0];
      const now = performance.now();
      touchRef.current = {
        active: true,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: now,
        currentY: touch.clientY,
        lastY: touch.clientY,
        lastTime: now,
        velocityPxPerMs: 0,
        axis: 'undecided',
        signaledScrollStart: false,
      };
    },
    []
  );

  // Non-passive native touchmove listener so e.preventDefault() blocks iOS rubber-band scrolling
  // during active vertical drags while leaving stationary taps (<10px) completely untouched.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleTouchMove = (event: TouchEvent) => {
      const gesture = touchRef.current;
      if (!gesture.active || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const dx = touch.clientX - gesture.startX;
      const dy = touch.clientY - gesture.startY;

      if (gesture.axis === 'undecided') {
        const nextAxis = classifyGestureAxis(dx, dy);
        if (nextAxis === 'undecided') {
          // Stationary tap (< 10px): do NOT enter drag state and do NOT preventDefault
          return;
        }
        gesture.axis = nextAxis;
        if (nextAxis === 'horizontal') {
          return;
        }

        // Entering vertical drag: commit any in-flight settle transition first
        if (isAnimatingRef.current) {
          finishSettle();
          // Re-anchor origin to current thumb position so there is no jump
          gesture.startY = touch.clientY;
          gesture.lastY = touch.clientY;
          gesture.startTime = performance.now();
          gesture.lastTime = gesture.startTime;
          gesture.velocityPxPerMs = 0;
        }

        if (!gesture.signaledScrollStart) {
          gesture.signaledScrollStart = true;
          onUserScrollStartRef.current?.();
        }
      }

      if (gesture.axis !== 'vertical') return;

      if (event.cancelable) {
        event.preventDefault();
      }

      gesture.currentY = touch.clientY;
      const now = performance.now();
      const dt = now - gesture.lastTime;
      if (dt >= 8) {
        gesture.velocityPxPerMs = (touch.clientY - gesture.lastY) / dt;
        gesture.lastY = touch.clientY;
        gesture.lastTime = now;
      }

      const rawDy = touch.clientY - gesture.startY;
      const appliedDragY = applyRubberBandDrag(
        rawDy,
        displayIndexRef.current,
        totalCountRef.current
      );

      applySlotStyles(appliedDragY, false);
    };

    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => {
      el.removeEventListener('touchmove', handleTouchMove);
    };
  }, [applySlotStyles, finishSettle]);

  const handleTouchEnd = useCallback(() => {
    const gesture = touchRef.current;
    touchRef.current = createIdleTouchState();

    if (!gesture.active || gesture.axis !== 'vertical') {
      return;
    }

    suppressClickUntilRef.current = performance.now() + 320;

    const now = performance.now();
    // If finger paused > 80ms before lifting, rely on distance threshold only
    let velocityPxPerMs = 0;
    if (now - gesture.lastTime <= 80) {
      if (gesture.velocityPxPerMs !== 0) {
        velocityPxPerMs = gesture.velocityPxPerMs;
      } else {
        const totalDt = Math.max(1, now - gesture.startTime);
        velocityPxPerMs = (gesture.currentY - gesture.startY) / totalDt;
      }
    }

    const direction = resolveSwipeCommit({
      dragY: dragYRef.current,
      velocityPxPerMs,
      viewportHeight: getViewportHeight(),
      currentIndex: displayIndexRef.current,
      totalCount: totalCountRef.current,
    });

    startSettleAnimation(direction, false);
  }, [getViewportHeight, startSettleAnimation]);

  const handleTouchCancel = useCallback(() => {
    const gesture = touchRef.current;
    touchRef.current = createIdleTouchState();

    if (!gesture.active || gesture.axis !== 'vertical') {
      return;
    }

    startSettleAnimation(0, false);
  }, [startSettleAnimation]);

  // Desktop wheel navigation with 320ms gesture cooldown lock
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      if (event.cancelable) {
        event.preventDefault();
      }

      const now = performance.now();
      const direction = resolveWheelStep({
        deltaX: event.deltaX,
        deltaY: event.deltaY,
        now,
        lastWheelTime: lastWheelTimeRef.current,
        currentIndex: displayIndexRef.current,
        totalCount: totalCountRef.current,
      });

      if (direction === 0) return;

      lastWheelTimeRef.current = now;
      if (isAnimatingRef.current) {
        finishSettle();
      }
      onUserScrollStartRef.current?.();
      startSettleAnimation(direction, true);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [finishSettle, startSettleAnimation]);

  // Desktop keyboard navigation (ArrowUp, ArrowDown, PageUp, PageDown, Space, j/k)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }

      const direction = resolveKeyboardStep({
        key: event.key,
        shiftKey: event.shiftKey,
        currentIndex: displayIndexRef.current,
        totalCount: totalCountRef.current,
      });

      if (direction === 0) return;

      event.preventDefault();
      if (isAnimatingRef.current) {
        finishSettle();
      }
      onUserScrollStartRef.current?.();
      startSettleAnimation(direction, true);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finishSettle, startSettleAnimation]);

  useEffect(() => {
    return () => {
      clearSettleTimer();
    };
  }, [clearSettleTimer]);

  const handleTransitionEnd = useCallback(
    (event: ReactTransitionEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.propertyName !== 'transform') return;
      if (!isAnimatingRef.current) return;
      finishSettle();
    },
    [finishSettle]
  );

  const handleContainerClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (performance.now() < suppressClickUntilRef.current) return;
      const selection = window.getSelection();
      if (selection && selection.toString().trim().length > 0) return;
      const target = event.target as HTMLElement;
      if (target.closest(INTERACTIVE_SELECTOR)) return;
      onCenterTap?.();
    },
    [onCenterTap]
  );

  const mountedSlots = getMountedSlots(displayIndex, totalCount);

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      onClick={handleContainerClick}
      className="folio-reel"
      role="feed"
      aria-label="Vertical book stream"
    >
      {mountedSlots.map(({ index, offset }) => (
        <div
          key={getItemKey ? getItemKey(index) : `slot-${index}`}
          ref={(node) => {
            if (node) {
              slotNodesRef.current.set(index, node);
            } else {
              slotNodesRef.current.delete(index);
            }
          }}
          onTransitionEnd={offset === 0 ? handleTransitionEnd : undefined}
          className="folio-pager-slot"
          style={{
            transform: buildSlotTransform(offset, dragYRef.current),
            transition: isAnimatingRef.current ? PAGER_SETTLE_TRANSITION : 'none',
          }}
        >
          {renderCard(index, offset === 0)}
        </div>
      ))}
    </div>
  );
}
