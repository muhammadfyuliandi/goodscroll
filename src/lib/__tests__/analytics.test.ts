import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import posthog from 'posthog-js';
import {
  initAnalytics,
  isStandaloneMode,
  resetAnalyticsForTests,
  trackAppOpened,
  trackCardSettled,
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
});
