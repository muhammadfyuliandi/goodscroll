import type { RitualState } from '@/types/folio';

const RITUAL_STORAGE_KEY = 'goodscroll:ritual:v1';
export const DEFAULT_DAILY_GOAL = 10;

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

export interface StreakComputation {
  currentStreak: number;
  longestStreak: number;
  todayCount: number;
  todayGoalMet: boolean;
  graceActive: boolean;
}

/**
 * Forgiving Streak Engine with a 1-day automatic grace period:
 * - Hitting `dailyGoal` on any calendar day marks that day complete.
 * - A single missed calendar day between two completed days does NOT break the streak.
 * - Missing 2 consecutive calendar days resets the streak cleanly.
 * - Today's streak remains alive if the last completed day was today, yesterday,
 *   or 2 days ago (1-day grace window active).
 */
export function computeForgivingStreak(
  dailyCounts: Record<string, number>,
  dailyGoal: number,
  todayKey: string = getLocalDateKey()
): StreakComputation {
  const goal = Math.max(1, dailyGoal);
  const todayCount = dailyCounts[todayKey] ?? 0;
  const todayGoalMet = todayCount >= goal;

  const isComplete = (key: string) => (dailyCounts[key] ?? 0) >= goal;

  // Determine anchor day for active streak
  const yesterdayKey = shiftDateKey(todayKey, -1);
  const twoDaysAgoKey = shiftDateKey(todayKey, -2);

  let anchorKey: string | null = null;
  let graceActive = false;

  if (isComplete(todayKey)) {
    anchorKey = todayKey;
  } else if (isComplete(yesterdayKey)) {
    anchorKey = yesterdayKey;
  } else if (isComplete(twoDaysAgoKey)) {
    // 1 missed day (yesterday) automatically protected by 1-day grace period
    anchorKey = twoDaysAgoKey;
    graceActive = true;
  }

  let currentStreak = 0;
  if (anchorKey) {
    let cursor = anchorKey;
    let consecutiveMisses = 0;

    // Walk backward up to 400 days counting completed days while allowing 1-day gaps
    for (let step = 0; step < 400; step += 1) {
      if (isComplete(cursor)) {
        currentStreak += 1;
        consecutiveMisses = 0;
      } else {
        consecutiveMisses += 1;
        if (consecutiveMisses >= 2) break;
      }
      cursor = shiftDateKey(cursor, -1);
    }
  }

  // Compute historical longest streak across all recorded completed dates
  const completedDates = Object.keys(dailyCounts)
    .filter((k) => (dailyCounts[k] ?? 0) >= goal && /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort();

  let longestStreak = currentStreak;
  let run = 0;
  let prevDate: string | null = null;

  for (const key of completedDates) {
    if (!prevDate) {
      run = 1;
    } else {
      const gap1 = shiftDateKey(prevDate, 1) === key;
      const gap2 = shiftDateKey(prevDate, 2) === key; // 1-day grace period
      if (gap1 || gap2) {
        run += 1;
      } else {
        run = 1;
      }
    }
    if (run > longestStreak) longestStreak = run;
    prevDate = key;
  }

  return {
    currentStreak,
    longestStreak,
    todayCount,
    todayGoalMet,
    graceActive,
  };
}

export function createInitialRitualState(dailyGoal: number = DEFAULT_DAILY_GOAL): RitualState {
  return {
    dailyGoal,
    dailyCounts: {},
    dailyMinutes: {},
    currentStreak: 0,
    longestStreak: 0,
    updatedAt: Date.now(),
  };
}

export function loadLocalRitualState(): RitualState {
  if (typeof localStorage === 'undefined') return createInitialRitualState();
  try {
    const raw = localStorage.getItem(RITUAL_STORAGE_KEY);
    if (!raw) return createInitialRitualState();
    const parsed = JSON.parse(raw) as Partial<RitualState>;
    const goal =
      typeof parsed.dailyGoal === 'number' && parsed.dailyGoal >= 3 && parsed.dailyGoal <= 100
        ? parsed.dailyGoal
        : DEFAULT_DAILY_GOAL;
    const dailyCounts = parsed.dailyCounts && typeof parsed.dailyCounts === 'object' ? parsed.dailyCounts : {};
    const dailyMinutes = parsed.dailyMinutes && typeof parsed.dailyMinutes === 'object' ? parsed.dailyMinutes : {};
    const computed = computeForgivingStreak(dailyCounts, goal);
    return {
      dailyGoal: goal,
      dailyCounts,
      dailyMinutes,
      currentStreak: computed.currentStreak,
      longestStreak: Math.max(computed.longestStreak, parsed.longestStreak ?? 0),
      updatedAt: parsed.updatedAt ?? Date.now(),
    };
  } catch {
    return createInitialRitualState();
  }
}

export function saveLocalRitualState(state: RitualState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(RITUAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore private-browsing quota issues
  }
}

export function recordRitualCardSwipe(
  prev: RitualState,
  estimatedSeconds: number,
  todayKey: string = getLocalDateKey()
): { nextState: RitualState; justCompletedDailyRitual: boolean } {
  const prevToday = prev.dailyCounts[todayKey] ?? 0;
  const nextToday = prevToday + 1;
  const prevMinutes = prev.dailyMinutes[todayKey] ?? 0;
  const addedMinutes = Math.max(0.15, Math.min(2.5, estimatedSeconds / 60));

  // Prune keys older than 180 days to keep Firestore document compact
  const cutoff = shiftDateKey(todayKey, -180);
  const dailyCounts: Record<string, number> = {};
  const dailyMinutes: Record<string, number> = {};

  for (const [k, v] of Object.entries(prev.dailyCounts)) {
    if (k >= cutoff) dailyCounts[k] = v;
  }
  for (const [k, v] of Object.entries(prev.dailyMinutes)) {
    if (k >= cutoff) dailyMinutes[k] = v;
  }

  dailyCounts[todayKey] = nextToday;
  dailyMinutes[todayKey] = Number((prevMinutes + addedMinutes).toFixed(2));

  const computed = computeForgivingStreak(dailyCounts, prev.dailyGoal, todayKey);
  const justCompletedDailyRitual = prevToday < prev.dailyGoal && nextToday >= prev.dailyGoal;

  const nextState: RitualState = {
    dailyGoal: prev.dailyGoal,
    dailyCounts,
    dailyMinutes,
    currentStreak: computed.currentStreak,
    longestStreak: Math.max(prev.longestStreak, computed.longestStreak),
    updatedAt: Date.now(),
  };

  return { nextState, justCompletedDailyRitual };
}

export interface HeatmapDayCell {
  dateKey: string;
  count: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
}

/**
 * Builds a 91-day (13 columns x 7 rows) OLED heatmap ending on `todayKey`.
 */
export function build90DayHeatmap(
  dailyCounts: Record<string, number>,
  dailyGoal: number,
  todayKey: string = getLocalDateKey()
): HeatmapDayCell[] {
  const goal = Math.max(1, dailyGoal);
  const cells: HeatmapDayCell[] = [];

  for (let offset = -90; offset <= 0; offset += 1) {
    const key = shiftDateKey(todayKey, offset);
    const count = dailyCounts[key] ?? 0;
    let intensity: 0 | 1 | 2 | 3 | 4 = 0;

    if (count > 0) {
      const ratio = count / goal;
      if (ratio >= 1.5) intensity = 4;
      else if (ratio >= 1) intensity = 3;
      else if (ratio >= 0.45) intensity = 2;
      else intensity = 1;
    }

    cells.push({
      dateKey: key,
      count,
      intensity,
      isToday: offset === 0,
    });
  }

  return cells;
}

export interface WeeklyReclaimedStats {
  cardsThisWeek: number;
  minutesThisWeek: number;
  activeDaysThisWeek: number;
}

export function computeWeeklyReclaimed(
  dailyCounts: Record<string, number>,
  dailyMinutes: Record<string, number>,
  todayKey: string = getLocalDateKey()
): WeeklyReclaimedStats {
  let cards = 0;
  let minutes = 0;
  let activeDays = 0;

  for (let offset = -6; offset <= 0; offset += 1) {
    const key = shiftDateKey(todayKey, offset);
    const c = dailyCounts[key] ?? 0;
    const m = dailyMinutes[key] ?? 0;
    if (c > 0) {
      cards += c;
      minutes += m > 0 ? m : c * 0.35;
      activeDays += 1;
    }
  }

  return {
    cardsThisWeek: cards,
    minutesThisWeek: Math.max(cards > 0 ? 1 : 0, Math.round(minutes)),
    activeDaysThisWeek: activeDays,
  };
}

export function mergeRitualStates(local: RitualState, cloud: RitualState): RitualState {
  const mergedCounts: Record<string, number> = { ...local.dailyCounts };
  const mergedMinutes: Record<string, number> = { ...local.dailyMinutes };

  for (const [k, v] of Object.entries(cloud.dailyCounts)) {
    mergedCounts[k] = Math.max(mergedCounts[k] ?? 0, v);
  }
  for (const [k, v] of Object.entries(cloud.dailyMinutes)) {
    mergedMinutes[k] = Math.max(mergedMinutes[k] ?? 0, v);
  }

  const dailyGoal = cloud.updatedAt > local.updatedAt ? cloud.dailyGoal : local.dailyGoal;
  const computed = computeForgivingStreak(mergedCounts, dailyGoal);

  return {
    dailyGoal,
    dailyCounts: mergedCounts,
    dailyMinutes: mergedMinutes,
    currentStreak: computed.currentStreak,
    longestStreak: Math.max(local.longestStreak, cloud.longestStreak, computed.longestStreak),
    updatedAt: Math.max(local.updatedAt, cloud.updatedAt),
  };
}
