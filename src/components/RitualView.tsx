import { useState } from 'react';
import { ArrowRight, Share2, ShieldCheck, X } from 'lucide-react';
import type { ReadingTheme, RitualState } from '@/types/folio';
import {
  build90DayHeatmap,
  computeWeeklyReclaimed,
  type StreakComputation,
} from '@/data/ritualEngine';
import { isIOSDevice, isStandaloneMode } from '@/lib/analytics';

const IOS_INSTALL_TIP_DISMISSED_KEY = 'goodscroll:iosInstallTipDismissed';

interface RitualViewProps {
  ritual: RitualState;
  summary: StreakComputation;
  theme: ReadingTheme;
  onUpdateGoal: (goal: number) => void;
  onShareRitual: () => void;
  onContinueReading: () => void;
}

const INTENSITY_COLORS_DARK: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: '#1B1B1F',
  1: '#4D2B1B',
  2: '#864324',
  3: '#C96536',
  4: '#EE9B5B',
};

const INTENSITY_COLORS_LIGHT: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'rgba(27, 26, 24, 0.08)',
  1: '#F1CBB2',
  2: '#E59F73',
  3: '#D97736',
  4: '#B45318',
};

const GOAL_OPTIONS = [5, 10, 20];

export function RitualView({
  ritual,
  summary,
  theme,
  onUpdateGoal,
  onShareRitual,
  onContinueReading,
}: RitualViewProps) {
  const isOled = theme === 'oled';
  const palette = isOled ? INTENSITY_COLORS_DARK : INTENSITY_COLORS_LIGHT;

  const [showIosInstallTip, setShowIosInstallTip] = useState<boolean>(() => {
    if (!isIOSDevice() || isStandaloneMode()) return false;
    try {
      return localStorage.getItem(IOS_INSTALL_TIP_DISMISSED_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  const dismissIosInstallTip = () => {
    setShowIosInstallTip(false);
    try {
      localStorage.setItem(IOS_INSTALL_TIP_DISMISSED_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const heatmap = build90DayHeatmap(ritual.dailyCounts, ritual.dailyGoal);
  const weekly = computeWeeklyReclaimed(ritual.dailyCounts, ritual.dailyMinutes);
  const progressRatio = Math.min(1, summary.todayCount / Math.max(1, ritual.dailyGoal));

  // Group 91 cells into 13 columns of 7 days (horizontal calendar)
  const weeks: Array<typeof heatmap> = [];
  for (let col = 0; col < 13; col += 1) {
    weeks.push(heatmap.slice(col * 7, col * 7 + 7));
  }

  const primaryCtaLabel =
    summary.todayCount === 0
      ? `Start Today's ${ritual.dailyGoal} Cards`
      : 'Continue Reading';

  return (
    <main
      className="min-h-dvh w-full px-5 sm:px-8 relative z-10"
      style={{
        paddingTop: 'calc(max(14px, calc(env(safe-area-inset-top, 0px) + 6px)) + 68px)',
        paddingBottom: 'calc(80px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div className="max-w-[540px] mx-auto space-y-7 pt-2">
        {/* Header */}
        <header className="space-y-2">
          <div className="inline-flex items-center gap-2 font-ui text-[11.5px] font-semibold tracking-[0.16em] uppercase text-[var(--ink-secondary)]">
            <span
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: '#D97736',
                boxShadow: '0 0 10px rgba(217, 119, 54, 0.6)',
              }}
            />
            <span>Reading Ritual</span>
          </div>

          <div className="flex items-baseline gap-3.5">
            <h1 className="font-editorial text-[42px] leading-none tracking-[-0.025em] font-medium text-[var(--ink-primary)] tabular-nums">
              {summary.currentStreak}
              <span className="text-[22px] text-[var(--ink-secondary)] ml-0.5">d</span>
            </h1>
            <p className="font-ui text-[14px] text-[var(--ink-secondary)] tabular-nums">
              {summary.todayCount} of {ritual.dailyGoal} cards today
            </p>
          </div>
        </header>

        {/* Today's Progress Bar */}
        <section className="space-y-2.5">
          <div
            className="h-[4px] w-full rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--hairline)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300 ease-out"
              style={{
                width: `${Math.max(summary.todayCount > 0 ? 6 : 0, Math.round(progressRatio * 100))}%`,
                backgroundColor: '#D97736',
              }}
            />
          </div>

          <div className="flex items-center justify-between font-ui text-[13px] text-[var(--ink-caption)]">
            <span>
              {summary.todayGoalMet
                ? 'Daily goal complete'
                : `${Math.max(0, ritual.dailyGoal - summary.todayCount)} cards left today`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D97736]" />
              <span>{summary.graceActive ? '1-day grace active' : '1-day grace included'}</span>
            </span>
          </div>
        </section>

        {/* 1. Last 90 Days Heatmap */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-ui text-[12px] font-semibold tracking-[0.14em] uppercase text-[var(--ink-muted)]">
              Last 90 Days
            </h2>
            <span className="font-ui text-[13px] text-[var(--ink-caption)] tabular-nums">
              Best · {ritual.longestStreak}d
            </span>
          </div>

          <div
            className="rounded-[22px] p-4 sm:p-5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--hairline)',
            }}
          >
            <div
              className="grid gap-[5px]"
              style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}
              role="img"
              aria-label="Last 90 days reading activity heatmap"
            >
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-[5px]">
                  {week.map((cell) => (
                    <div
                      key={cell.dateKey}
                      title={`${cell.dateKey}: ${cell.count} cards`}
                      className="w-full aspect-square rounded-[4px] transition-colors"
                      style={{
                        backgroundColor: palette[cell.intensity],
                        boxShadow:
                          isOled && cell.intensity >= 3
                            ? '0 0 8px rgba(217, 119, 54, 0.25)'
                            : undefined,
                        outline: cell.isToday ? '1.5px solid var(--ink-primary)' : undefined,
                        outlineOffset: cell.isToday ? '1px' : undefined,
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>

            <div className="mt-3.5 flex items-center justify-between font-ui text-[11.5px] text-[var(--ink-muted)]">
              <span>90 days ago</span>
              <div className="flex items-center gap-1.5">
                <span>Less</span>
                {([0, 1, 2, 3, 4] as const).map((lvl) => (
                  <span
                    key={lvl}
                    className="w-2.5 h-2.5 rounded-[2.5px]"
                    style={{ backgroundColor: palette[lvl] }}
                  />
                ))}
                <span>More</span>
              </div>
              <span>Today</span>
            </div>
          </div>
        </section>

        {/* 2. Doomscroll Reclaimed Card */}
        <section
          className="rounded-[22px] p-5 space-y-4"
          style={{
            background: isOled
              ? 'linear-gradient(145deg, rgba(217, 119, 54, 0.14) 0%, rgba(20, 20, 24, 0.96) 70%)'
              : 'linear-gradient(145deg, rgba(217, 119, 54, 0.11) 0%, var(--bg-elevated) 72%)',
            border: '1px solid rgba(217, 119, 54, 0.26)',
          }}
        >
          <div className="space-y-1">
            <p className="font-ui text-[11px] font-semibold tracking-[0.16em] uppercase text-[#D97736]">
              Doomscroll Reclaimed
            </p>
            <h3 className="font-editorial text-[24px] leading-[1.22] tracking-[-0.015em] font-medium text-[var(--ink-primary)] pt-0.5">
              {weekly.minutesThisWeek} mins reclaimed this week
            </h3>
            <p className="font-ui text-[13px] text-[var(--ink-caption)] tabular-nums">
              {weekly.cardsThisWeek} {weekly.cardsThisWeek === 1 ? 'card' : 'cards'} read
            </p>
          </div>

          <button
            type="button"
            onClick={onShareRitual}
            className="h-9 px-4 rounded-full font-ui text-[13px] font-medium inline-flex items-center gap-1.5 transition-transform active:scale-96 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--ink-primary)',
              border: '1px solid var(--hairline)',
            }}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Weekly Story</span>
          </button>
        </section>

        {/* 3. Daily Goal Stepper */}
        <section
          className="rounded-[20px] px-4 py-3.5 flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          <div>
            <p className="font-ui text-[14px] font-medium text-[var(--ink-primary)]">
              Daily Goal
            </p>
            <p className="font-ui text-[13px] text-[var(--ink-caption)]">Cards per day</p>
          </div>
          <div
            className="p-1 rounded-full inline-flex items-center gap-1"
            style={{ backgroundColor: 'var(--sheet-input-bg)' }}
          >
            {GOAL_OPTIONS.map((goal) => {
              const active = ritual.dailyGoal === goal;
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => onUpdateGoal(goal)}
                  className="h-8 px-3.5 rounded-full font-ui text-[13px] font-medium transition-all cursor-pointer tabular-nums"
                  style={
                    active
                      ? { backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }
                      : { color: 'var(--ink-secondary)' }
                  }
                >
                  {goal}
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Close the Habit Loop: Full-Width Primary CTA */}
        <div className="pt-2">
          <button
            type="button"
            onClick={onContinueReading}
            className="w-full h-12 rounded-full font-ui text-[14.5px] font-medium inline-flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.98] cursor-pointer shadow-sm"
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            <span>{primaryCtaLabel}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={2.1} />
          </button>

          {showIosInstallTip && (
            <div
              className="mt-4 rounded-[14px] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--hairline)',
              }}
            >
              <p className="font-ui text-[12.5px] leading-snug text-[var(--ink-secondary)]">
                Tip: Tap Share → Add to Home Screen for full-screen, offline reading.
              </p>
              <button
                type="button"
                onClick={dismissIosInstallTip}
                aria-label="Dismiss Home Screen tip"
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {import.meta.env.VITE_FEEDBACK_URL && (
            <div className="pt-4 text-center">
              <a
                href={import.meta.env.VITE_FEEDBACK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-ui text-[13px] text-[var(--ink-caption)] opacity-80 hover:opacity-100 active:opacity-60 transition-opacity inline-block"
              >
                Send feedback · Report a bug ↗
              </a>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
