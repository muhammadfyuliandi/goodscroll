import { describe, expect, it } from 'vitest';
import {
  PAGER_RUBBER_BAND_FACTOR,
  PAGER_WHEEL_COOLDOWN_MS,
  applyRubberBandDrag,
  buildSlotTransform,
  classifyGestureAxis,
  getMountedSlots,
  isStationaryTap,
  resolveKeyboardStep,
  resolveSwipeCommit,
  resolveWheelStep,
} from '@/components/verticalPagerLogic';

describe('verticalPagerLogic', () => {
  describe('3-card window mounting & transforms', () => {
    it('mounts at most 3 cards (prev, current, next) clamped to bounds', () => {
      expect(getMountedSlots(0, 10)).toEqual([
        { index: 0, offset: 0 },
        { index: 1, offset: 1 },
      ]);

      expect(getMountedSlots(4, 10)).toEqual([
        { index: 3, offset: -1 },
        { index: 4, offset: 0 },
        { index: 5, offset: 1 },
      ]);

      expect(getMountedSlots(9, 10)).toEqual([
        { index: 8, offset: -1 },
        { index: 9, offset: 0 },
      ]);

      expect(getMountedSlots(0, 1)).toEqual([{ index: 0, offset: 0 }]);
      expect(getMountedSlots(0, 0)).toEqual([]);
    });

    it('builds GPU-accelerated translate3d calc transforms', () => {
      expect(buildSlotTransform(-1, 24)).toBe('translate3d(0, calc((-1 * 100%) + 24px), 0)');
      expect(buildSlotTransform(0, -120)).toBe('translate3d(0, calc((0 * 100%) + -120px), 0)');
      expect(buildSlotTransform(1, 0)).toBe('translate3d(0, calc((1 * 100%) + 0px), 0)');
    });
  });

  describe('±1 card commit and bounds clamping', () => {
    const viewportHeight = 800; // 16% threshold = 128px

    it('commits +1 when swiping up past 16% of viewport height', () => {
      expect(
        resolveSwipeCommit({
          dragY: -130,
          velocityPxPerMs: -0.1,
          viewportHeight,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(1);
    });

    it('commits -1 when swiping down past 16% of viewport height', () => {
      expect(
        resolveSwipeCommit({
          dragY: 130,
          velocityPxPerMs: 0.1,
          viewportHeight,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(-1);
    });

    it('commits ±1 on fast flick exceeding 0.35 px/ms even below distance threshold', () => {
      expect(
        resolveSwipeCommit({
          dragY: -40,
          velocityPxPerMs: -0.42,
          viewportHeight,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(1);

      expect(
        resolveSwipeCommit({
          dragY: 40,
          velocityPxPerMs: 0.42,
          viewportHeight,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(-1);
    });

    it('springs back (0) when below both distance and velocity thresholds', () => {
      expect(
        resolveSwipeCommit({
          dragY: -100,
          velocityPxPerMs: -0.2,
          viewportHeight,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(0);

      expect(
        resolveSwipeCommit({
          dragY: 100,
          velocityPxPerMs: 0.2,
          viewportHeight,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(0);
    });

    it('clamps commits and applies 0.25x rubber-band resistance at Card 0 and last card', () => {
      // At Card 0 dragging down
      expect(applyRubberBandDrag(120, 0, 10)).toBe(120 * PAGER_RUBBER_BAND_FACTOR);
      expect(
        resolveSwipeCommit({
          dragY: 200,
          velocityPxPerMs: 0.9,
          viewportHeight,
          currentIndex: 0,
          totalCount: 10,
        })
      ).toBe(0);

      // At last card dragging up
      expect(applyRubberBandDrag(-120, 9, 10)).toBe(-120 * PAGER_RUBBER_BAND_FACTOR);
      expect(
        resolveSwipeCommit({
          dragY: -200,
          velocityPxPerMs: -0.9,
          viewportHeight,
          currentIndex: 9,
          totalCount: 10,
        })
      ).toBe(0);

      // In-bounds dragging remains 1:1
      expect(applyRubberBandDrag(-120, 0, 10)).toBe(-120);
      expect(applyRubberBandDrag(120, 9, 10)).toBe(120);
    });
  });

  describe('desktop wheel cooldown and threshold', () => {
    it('advances/rewinds by 1 when deltaY exceeds 12px and outside 320ms cooldown', () => {
      expect(
        resolveWheelStep({
          deltaY: 40,
          now: 1000,
          lastWheelTime: 0,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(1);

      expect(
        resolveWheelStep({
          deltaY: -40,
          now: 1000,
          lastWheelTime: 0,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(-1);
    });

    it('locks wheel events during the 320ms cooldown window', () => {
      const lastWheelTime = 1000;
      expect(
        resolveWheelStep({
          deltaY: 80,
          now: lastWheelTime + PAGER_WHEEL_COOLDOWN_MS - 1,
          lastWheelTime,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(0);

      expect(
        resolveWheelStep({
          deltaY: 80,
          now: lastWheelTime + PAGER_WHEEL_COOLDOWN_MS,
          lastWheelTime,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(1);
    });

    it('ignores micro deltas (<= 12), horizontal wheel gestures, and out-of-bounds steps', () => {
      expect(
        resolveWheelStep({
          deltaY: 12,
          now: 1000,
          lastWheelTime: 0,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(0);

      expect(
        resolveWheelStep({
          deltaX: 60,
          deltaY: 20,
          now: 1000,
          lastWheelTime: 0,
          currentIndex: 2,
          totalCount: 10,
        })
      ).toBe(0);

      expect(
        resolveWheelStep({
          deltaY: -40,
          now: 1000,
          lastWheelTime: 0,
          currentIndex: 0,
          totalCount: 10,
        })
      ).toBe(0);

      expect(
        resolveWheelStep({
          deltaY: 40,
          now: 1000,
          lastWheelTime: 0,
          currentIndex: 9,
          totalCount: 10,
        })
      ).toBe(0);
    });
  });

  describe('keyboard navigation', () => {
    it('supports ArrowDown, ArrowUp, PageDown, PageUp, and Space', () => {
      expect(resolveKeyboardStep({ key: 'ArrowDown', currentIndex: 2, totalCount: 10 })).toBe(1);
      expect(resolveKeyboardStep({ key: 'PageDown', currentIndex: 2, totalCount: 10 })).toBe(1);
      expect(resolveKeyboardStep({ key: ' ', currentIndex: 2, totalCount: 10 })).toBe(1);

      expect(resolveKeyboardStep({ key: 'ArrowUp', currentIndex: 2, totalCount: 10 })).toBe(-1);
      expect(resolveKeyboardStep({ key: 'PageUp', currentIndex: 2, totalCount: 10 })).toBe(-1);
      expect(
        resolveKeyboardStep({ key: ' ', shiftKey: true, currentIndex: 2, totalCount: 10 })
      ).toBe(-1);
    });

    it('clamps keyboard navigation at Card 0 and last card', () => {
      expect(resolveKeyboardStep({ key: 'ArrowUp', currentIndex: 0, totalCount: 10 })).toBe(0);
      expect(resolveKeyboardStep({ key: 'PageUp', currentIndex: 0, totalCount: 10 })).toBe(0);
      expect(resolveKeyboardStep({ key: 'ArrowDown', currentIndex: 9, totalCount: 10 })).toBe(0);
      expect(resolveKeyboardStep({ key: 'PageDown', currentIndex: 9, totalCount: 10 })).toBe(0);
      expect(resolveKeyboardStep({ key: ' ', currentIndex: 9, totalCount: 10 })).toBe(0);
    });
  });

  describe('double-tap highlight preservation & gesture axis locking', () => {
    it('treats stationary taps (< 10px) as undecided so drag and preventDefault never fire', () => {
      expect(isStationaryTap(0, 0)).toBe(true);
      expect(isStationaryTap(9, -9)).toBe(true);
      expect(classifyGestureAxis(4, -6)).toBe('undecided');
      expect(classifyGestureAxis(-9, 9)).toBe('undecided');
    });

    it('ignores horizontal swipes and locks vertical drags cleanly', () => {
      expect(classifyGestureAxis(25, 10)).toBe('horizontal');
      expect(classifyGestureAxis(-18, -12)).toBe('horizontal');
      expect(classifyGestureAxis(6, -14)).toBe('vertical');
      expect(classifyGestureAxis(10, 10)).toBe('vertical');
    });
  });
});
