export const PAGER_COMMIT_DISTANCE_RATIO = 0.16;
export const PAGER_COMMIT_VELOCITY_PX_PER_MS = 0.35;
export const PAGER_RUBBER_BAND_FACTOR = 0.25;
export const PAGER_TAP_SLOP_PX = 10;
export const PAGER_WHEEL_THRESHOLD_PX = 12;
export const PAGER_WHEEL_COOLDOWN_MS = 320;
export const PAGER_SETTLE_DURATION_MS = 260;
export const PAGER_SETTLE_TIMEOUT_MS = 300;
export const PAGER_SETTLE_TRANSITION = `transform ${PAGER_SETTLE_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

export type PagerDirection = -1 | 0 | 1;
export type GestureAxis = 'undecided' | 'vertical' | 'horizontal';

export interface MountedSlot {
  index: number;
  offset: -1 | 0 | 1;
}

export function clampCardIndex(index: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  return Math.max(0, Math.min(totalCount - 1, index));
}

export function getMountedSlots(activeIndex: number, totalCount: number): MountedSlot[] {
  if (totalCount <= 0) return [];
  const current = clampCardIndex(activeIndex, totalCount);
  const slots: MountedSlot[] = [];

  for (const offset of [-1, 0, 1] as const) {
    const index = current + offset;
    if (index >= 0 && index < totalCount) {
      slots.push({ index, offset });
    }
  }

  return slots;
}

export function buildSlotTransform(offset: -1 | 0 | 1, dragY: number): string {
  return `translate3d(0, calc((${offset} * 100%) + ${dragY}px), 0)`;
}

export function classifyGestureAxis(
  dx: number,
  dy: number,
  slopPx: number = PAGER_TAP_SLOP_PX
): GestureAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < slopPx && absY < slopPx) {
    return 'undecided';
  }
  if (absX > absY) {
    return 'horizontal';
  }
  return 'vertical';
}

export function isStationaryTap(
  dx: number,
  dy: number,
  slopPx: number = PAGER_TAP_SLOP_PX
): boolean {
  return Math.abs(dx) < slopPx && Math.abs(dy) < slopPx;
}

export function applyRubberBandDrag(
  rawDy: number,
  currentIndex: number,
  totalCount: number
): number {
  if (totalCount <= 1) {
    return rawDy * PAGER_RUBBER_BAND_FACTOR;
  }
  const pullingPastStart = currentIndex <= 0 && rawDy > 0;
  const pullingPastEnd = currentIndex >= totalCount - 1 && rawDy < 0;
  if (pullingPastStart || pullingPastEnd) {
    return rawDy * PAGER_RUBBER_BAND_FACTOR;
  }
  return rawDy;
}

export interface SwipeCommitInput {
  dragY: number;
  velocityPxPerMs: number;
  viewportHeight: number;
  currentIndex: number;
  totalCount: number;
}

export function resolveSwipeCommit({
  dragY,
  velocityPxPerMs,
  viewportHeight,
  currentIndex,
  totalCount,
}: SwipeCommitInput): PagerDirection {
  if (totalCount <= 1 || viewportHeight <= 0) return 0;

  const distanceThreshold = viewportHeight * PAGER_COMMIT_DISTANCE_RATIO;

  // Swiping UP (negative dragY / negative velocity) -> advance to next card (+1)
  if (dragY < 0 && currentIndex < totalCount - 1) {
    if (
      Math.abs(dragY) > distanceThreshold ||
      velocityPxPerMs < -PAGER_COMMIT_VELOCITY_PX_PER_MS
    ) {
      return 1;
    }
  }

  // Swiping DOWN (positive dragY / positive velocity) -> rewind to previous card (-1)
  if (dragY > 0 && currentIndex > 0) {
    if (
      Math.abs(dragY) > distanceThreshold ||
      velocityPxPerMs > PAGER_COMMIT_VELOCITY_PX_PER_MS
    ) {
      return -1;
    }
  }

  return 0;
}

export interface WheelStepInput {
  deltaX?: number;
  deltaY: number;
  now: number;
  lastWheelTime: number;
  currentIndex: number;
  totalCount: number;
  cooldownMs?: number;
  thresholdPx?: number;
}

export function resolveWheelStep({
  deltaX = 0,
  deltaY,
  now,
  lastWheelTime,
  currentIndex,
  totalCount,
  cooldownMs = PAGER_WHEEL_COOLDOWN_MS,
  thresholdPx = PAGER_WHEEL_THRESHOLD_PX,
}: WheelStepInput): PagerDirection {
  if (totalCount <= 1) return 0;
  if (Math.abs(deltaY) <= thresholdPx) return 0;
  if (Math.abs(deltaX) > Math.abs(deltaY)) return 0;
  if (now - lastWheelTime < cooldownMs) return 0;

  if (deltaY > 0 && currentIndex < totalCount - 1) {
    return 1;
  }
  if (deltaY < 0 && currentIndex > 0) {
    return -1;
  }
  return 0;
}

export interface KeyboardStepInput {
  key: string;
  shiftKey?: boolean;
  currentIndex: number;
  totalCount: number;
}

export function resolveKeyboardStep({
  key,
  shiftKey = false,
  currentIndex,
  totalCount,
}: KeyboardStepInput): PagerDirection {
  if (totalCount <= 1) return 0;

  const wantsNext =
    key === 'ArrowDown' ||
    key === 'PageDown' ||
    key === 'j' ||
    (key === ' ' && !shiftKey);

  const wantsPrev =
    key === 'ArrowUp' ||
    key === 'PageUp' ||
    key === 'k' ||
    (key === ' ' && shiftKey);

  if (wantsNext && currentIndex < totalCount - 1) {
    return 1;
  }
  if (wantsPrev && currentIndex > 0) {
    return -1;
  }
  return 0;
}
