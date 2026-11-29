import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import { getGoodscrollFirebaseApp } from '@/services/firebaseSync';

export type GoodscrollAnalyticsEvent =
  | 'book_imported'
  | 'classic_added'
  | 'pasted_text_imported'
  | 'highlight_shared'
  | 'daily_ritual_completed'
  | 'checkout_clicked';

let analyticsPromise: Promise<Analytics | null> | null = null;

function resolveAnalytics(): Promise<Analytics | null> {
  if (analyticsPromise) return analyticsPromise;

  analyticsPromise = (async () => {
    if (typeof window === 'undefined') return null;
    try {
      const supported = await isSupported();
      if (!supported) return null;
      const app = getGoodscrollFirebaseApp();
      if (!app) return null;
      return getAnalytics(app);
    } catch {
      return null;
    }
  })();

  return analyticsPromise;
}

export function trackGoodscrollEvent(
  eventName: GoodscrollAnalyticsEvent,
  params?: Record<string, string | number | boolean>
): void {
  void resolveAnalytics().then((analytics) => {
    if (!analytics) return;
    try {
      logEvent(analytics, eventName, params);
    } catch {
      // Never block user interaction on analytics failure
    }
  });
}
