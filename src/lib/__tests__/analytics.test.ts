import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import posthog from 'posthog-js';
import {
  initAnalytics,
  isRunningInTWA,
  isStandaloneMode,
  resetAnalyticsForTests,
  trackAppOpened,
  trackCardSettled,
  trackCheckoutClicked,
  trackPaywallViewed,
} from '@/lib/analytics';

vi.mock('posthog-js', () => ({
  default: {
    init: vi.fn(),
    capture: vi.fn(),
  },
}));

describe('analytics', () => {
  beforeEach(() => {
    resetAnalyticsForTests();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('safely no-ops when VITE_POSTHOG_KEY is missing', () => {
    vi.stubEnv('VITE_POSTHOG_KEY', '');

    expect(initAnalytics()).toBe(false);
    trackAppOpened({ is_standalone: false, theme: 'oled' });
    for (let i = 0; i < 6; i += 1) {
      trackCardSettled();
    }

    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('fires session_5_cards only once per session', () => {
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test_key');

    for (let i = 0; i < 8; i += 1) {
      trackCardSettled();
    }

    expect(posthog.init).toHaveBeenCalledTimes(1);
    expect(posthog.capture).toHaveBeenCalledTimes(1);
    expect(posthog.capture).toHaveBeenCalledWith('session_5_cards', undefined);
  });

  it('detects standalone mode via matchMedia or iOS navigator.standalone', () => {
    const originalWindow = globalThis.window;

    try {
      vi.stubGlobal('window', {
        matchMedia: () => ({ matches: false }),
        navigator: { standalone: false },
      });
      expect(isStandaloneMode()).toBe(false);

      vi.stubGlobal('window', {
        matchMedia: () => ({ matches: true }),
        navigator: { standalone: false },
      });
      expect(isStandaloneMode()).toBe(true);

      vi.stubGlobal('window', {
        matchMedia: () => ({ matches: false }),
        navigator: { standalone: true },
      });
      expect(isStandaloneMode()).toBe(true);
    } finally {
      vi.stubGlobal('window', originalWindow);
    }
  });

  it('tracks paywall_viewed and checkout_clicked demand events', () => {
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test_key');

    trackPaywallViewed({ trigger: 'upload_limit' });
    trackCheckoutClicked({ plan: 'lifetime', price_usd: 12, checkout_enabled: false });

    expect(posthog.capture).toHaveBeenCalledWith('paywall_viewed', { trigger: 'upload_limit' });
    expect(posthog.capture).toHaveBeenCalledWith('checkout_clicked', {
      plan: 'lifetime',
      price_usd: 12,
      checkout_enabled: false,
    });
  });

  it('detects Android TWA via document.referrer or ?source=twa persisted in sessionStorage', () => {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;
    const originalSessionStorage = globalThis.sessionStorage;

    const store = new Map<string, string>();
    const mockSessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };

    try {
      vi.stubGlobal('sessionStorage', mockSessionStorage);
      vi.stubGlobal('window', { location: { search: '' } });
      vi.stubGlobal('document', { referrer: '' });
      expect(isRunningInTWA()).toBe(false);

      vi.stubGlobal('window', { location: { search: '?source=twa' } });
      expect(isRunningInTWA()).toBe(true);

      // Persists across route changes without query param
      vi.stubGlobal('window', { location: { search: '' } });
      expect(isRunningInTWA()).toBe(true);

      // Detects android-app:// referrer on fresh session
      store.clear();
      vi.stubGlobal('document', { referrer: 'android-app://eu.goodscroll.twa' });
      expect(isRunningInTWA()).toBe(true);
    } finally {
      vi.stubGlobal('window', originalWindow);
      vi.stubGlobal('document', originalDocument);
      vi.stubGlobal('sessionStorage', originalSessionStorage);
    }
  });
});
