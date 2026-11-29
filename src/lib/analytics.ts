import posthog from 'posthog-js';

let initialized = false;
let sessionCardsSettled = 0;
let sessionFiveCardsFired = false;

function getPostHogKey(): string | undefined {
  return import.meta.env.VITE_POSTHOG_KEY || undefined;
}

export function initAnalytics(): boolean {
  if (initialized) return true;
  const key = getPostHogKey();
  if (!key) return false;

  try {
    posthog.init(key, {
      api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://eu.i.posthog.com',
      persistence: 'memory',
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      disable_session_recording: true,
      respect_dnt: true,
    });
    initialized = true;
    return true;
  } catch {
    return false;
  }
}

function safeCapture(event: string, properties?: Record<string, unknown>): void {
  if (!getPostHogKey()) return;
  if (!initialized && !initAnalytics()) return;

  try {
    posthog.capture(event, properties);
  } catch {
    // Ignore ad-blocker or offline errors
  }
}

export function trackAppOpened(props: { is_standalone: boolean; theme: string }): void {
  safeCapture('app_opened', props);
}

export function trackCardSettled(): void {
  sessionCardsSettled += 1;
  if (!sessionFiveCardsFired && sessionCardsSettled >= 5) {
    sessionFiveCardsFired = true;
    safeCapture('session_5_cards');
  }
}

export function trackDailyGoalCompleted(props: { daily_goal: number; current_streak: number }): void {
  safeCapture('daily_goal_completed', props);
}

export function trackBookAdded(props: { source: 'classic' | 'upload' | 'paste' }): void {
  safeCapture('book_added', props);
}

export function trackHighlightSaved(): void {
  safeCapture('highlight_saved');
}

export function trackUploadLimitHit(): void {
  safeCapture('upload_limit_hit');
}

export function resetAnalyticsForTests(): void {
  initialized = false;
  sessionCardsSettled = 0;
  sessionFiveCardsFired = false;
}
