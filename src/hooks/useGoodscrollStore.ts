import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppViewMode,
  CompiledBook,
  CompileTelemetry,
  ReaderSettings,
  ReadingProgress,
  RitualState,
  SavedCardEntry,
  StoryCard,
} from '@/types/folio';
import type { ShareCardMode } from '@/utils/shareCardRenderer';
import { goodscrollStorage } from '@/data/repositories';
import { getStarterBooks } from '@/data/starterManuscripts';
import {
  isRunningInTWA,
  trackBookAdded,
  trackCardSettled,
  trackDailyGoalCompleted,
  trackHighlightSaved,
  trackUploadLimitHit,
  type PaywallTrigger,
} from '@/lib/analytics';
import {
  computeForgivingStreak,
  getLocalDateKey,
  loadLocalRitualState,
  mergeRitualStates,
  recordRitualCardSwipe,
  saveLocalRitualState,
} from '@/data/ritualEngine';
import {
  fetchAndCompileClassic,
  STARTER_CLASSIC_SPECS,
} from '@/services/classicCatalog';
import { compileTextBook, compileUploadedFile, slugifyBookId } from '@/engine/compiler';
import {
  fetchAndCompileGutendexBook,
  type GutendexBook,
} from '@/services/gutendexService';
import { trackGoodscrollEvent } from '@/services/analytics';
import {
  observeGoodscrollAuth,
  pullCloudUserState,
  pushCloudProgress,
  pushCloudRitual,
  pushCloudSavedCard,
  pushCloudSettings,
  removeCloudSavedCard,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  type GoodscrollUserProfile,
} from '@/services/firebaseSync';

const THEME_HEX: Record<ReaderSettings['theme'], string> = {
  paper: '#FAF8F4',
  light: '#FFFFFF',
  sepia: '#F3EBD8',
  oled: '#000000',
};

const HIGHLIGHT_HINT_SEEN_KEY = 'goodscroll_highlight_hint_seen';
const IMPORT_NUDGE_SEEN_KEY = 'goodscroll_import_nudge_seen';
export const DAILY_TOAST_SHOWN_DATE_KEY = 'goodscroll:dailyToastShownDate';
export const FREE_IMPORT_LIMIT = 3;

export interface ImportBanner {
  status: 'compiling' | 'success' | 'error';
  message: string;
  bookId?: string;
  telemetry?: CompileTelemetry;
}

export interface ShareStudioRequest {
  book?: CompiledBook;
  card?: StoryCard;
  mode: ShareCardMode;
  progressPercent: number;
}

export interface DailyRitualCompleteToast {
  streak: number;
}

export function mergeGuestProgressMaps(
  local: Record<string, ReadingProgress>,
  cloud: Record<string, ReadingProgress>
): {
  merged: Record<string, ReadingProgress>;
  toSaveLocal: ReadingProgress[];
  toPushCloud: ReadingProgress[];
} {
  const merged: Record<string, ReadingProgress> = { ...local };
  const toSaveLocal: ReadingProgress[] = [];
  const toPushCloud: ReadingProgress[] = [];
  const allBookIds = new Set([...Object.keys(local), ...Object.keys(cloud)]);

  for (const bookId of allBookIds) {
    const localRow = local[bookId];
    const cloudRow = cloud[bookId];

    if (localRow && !cloudRow) {
      merged[bookId] = localRow;
      toPushCloud.push(localRow);
    } else if (!localRow && cloudRow) {
      merged[bookId] = cloudRow;
      toSaveLocal.push(cloudRow);
    } else if (localRow && cloudRow) {
      const cloudIsEmptyStub = cloudRow.cardIndex === 0 && localRow.cardIndex > 0;
      const preferCloud =
        !cloudIsEmptyStub &&
        (cloudRow.updatedAt > localRow.updatedAt ||
          (cloudRow.updatedAt === localRow.updatedAt && cloudRow.cardIndex > localRow.cardIndex));

      if (preferCloud) {
        merged[bookId] = cloudRow;
        toSaveLocal.push(cloudRow);
      } else {
        merged[bookId] = localRow;
        if (
          localRow.cardIndex !== cloudRow.cardIndex ||
          localRow.updatedAt > cloudRow.updatedAt
        ) {
          toPushCloud.push(localRow);
        }
      }
    }
  }

  return { merged, toSaveLocal, toPushCloud };
}

export function mergeGuestSavedCards(
  local: SavedCardEntry[],
  cloud: SavedCardEntry[]
): {
  merged: SavedCardEntry[];
  toSaveLocal: SavedCardEntry[];
  toPushCloud: SavedCardEntry[];
} {
  const localById = new Map(local.map((item) => [item.id, item]));
  const cloudById = new Map(cloud.map((item) => [item.id, item]));
  const mergedById = new Map<string, SavedCardEntry>();
  const toSaveLocal: SavedCardEntry[] = [];
  const toPushCloud: SavedCardEntry[] = [];

  for (const [id, item] of localById.entries()) {
    mergedById.set(id, item);
    if (!cloudById.has(id)) {
      toPushCloud.push(item);
    }
  }

  for (const [id, item] of cloudById.entries()) {
    if (!mergedById.has(id)) {
      mergedById.set(id, item);
      toSaveLocal.push(item);
    }
  }

  const merged = Array.from(mergedById.values()).sort((a, b) => b.savedAt - a.savedAt);
  return { merged, toSaveLocal, toPushCloud };
}

export function pickDefaultActiveBookId(
  bookList: CompiledBook[],
  progMap: Record<string, ReadingProgress>
): string | null {
  if (bookList.length === 0) return null;

  // 1. Most recently read book (any source) with progress > 0
  const withProgress = bookList
    .filter((b) => progMap[b.id] && (progMap[b.id].cardIndex > 0 || progMap[b.id].updatedAt > 0))
    .sort((a, b) => (progMap[b.id]?.updatedAt ?? 0) - (progMap[a.id]?.updatedAt ?? 0));
  if (withProgress.length > 0) {
    return withProgress[0].id;
  }

  // 2. Most recently added personal book / classic / paste
  const userBooks = bookList.filter((b) => b.source !== 'starter');
  if (userBooks.length > 0) {
    return userBooks[0].id;
  }

  // 3. Starter Edition (first-time visitor opens directly on Card 1)
  return (
    bookList.find((b) => b.id === 'classic-marcus-meditations')?.id ??
    bookList[0]?.id ??
    null
  );
}

function getInitialViewFromPath(): AppViewMode {
  if (typeof window === 'undefined') return 'read';
  const p = window.location.pathname.toLowerCase();
  if (/^\/library\/?$/.test(p)) return 'library';
  if (/^\/ritual\/?$/.test(p)) return 'ritual';
  if (/^\/(about|welcome)\/?$/.test(p)) return 'about';
  if (/^\/privacy\/?$/.test(p)) return 'privacy';
  if (/^\/terms\/?$/.test(p)) return 'terms';
  return 'read';
}

function checkInitialHintState(): {
  showHighlightHint: boolean;
  importNudgeDismissed: boolean;
} {
  if (typeof window === 'undefined') {
    return { showHighlightHint: false, importNudgeDismissed: false };
  }
  try {
    const hintSeen = localStorage.getItem(HIGHLIGHT_HINT_SEEN_KEY) === 'true';
    const nudgeSeen = localStorage.getItem(IMPORT_NUDGE_SEEN_KEY) === 'true';
    return {
      showHighlightHint: !hintSeen,
      importNudgeDismissed: nudgeSeen,
    };
  } catch {
    return { showHighlightHint: true, importNudgeDismissed: false };
  }
}

export function shouldShowDailyCompleteToast(todayKey: string = getLocalDateKey()): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    return localStorage.getItem(DAILY_TOAST_SHOWN_DATE_KEY) !== todayKey;
  } catch {
    return true;
  }
}

export function markDailyCompleteToastShown(todayKey: string = getLocalDateKey()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DAILY_TOAST_SHOWN_DATE_KEY, todayKey);
  } catch {
    // Ignore storage errors
  }
}

export function useGoodscrollStore() {
  const initialHints = useMemo(() => checkInitialHintState(), []);
  const starterSeed = useMemo(() => getStarterBooks(), []);

  const [books, setBooks] = useState<CompiledBook[]>(starterSeed);
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>({});
  const [savedCards, setSavedCards] = useState<SavedCardEntry[]>([]);
  const [settings, setSettings] = useState<ReaderSettings>(() => goodscrollStorage.getSettings());
  const [ritual, setRitual] = useState<RitualState>(() => loadLocalRitualState());
  const [dailyCompleteToast, setDailyCompleteToast] = useState<DailyRitualCompleteToast | null>(
    null
  );

  const [showHighlightHint, setShowHighlightHint] = useState<boolean>(
    initialHints.showHighlightHint
  );
  const [importNudgeDismissed, setImportNudgeDismissed] = useState<boolean>(
    initialHints.importNudgeDismissed
  );
  const [sessionCardsSwiped, setSessionCardsSwiped] = useState(0);

  const [viewMode, setViewMode] = useState<AppViewMode>(getInitialViewFromPath);
  const [activeBookId, setActiveBookId] = useState<string | null>(
    () => starterSeed[0]?.id ?? null
  );
  const [readerJump, setReaderJump] = useState<{ index: number; nonce: number }>({
    index: 0,
    nonce: 0,
  });
  const [activeReaderIndex, setActiveReaderIndex] = useState(0);

  const [isChromeVisible, setIsChromeVisible] = useState(true);
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);
  const [isChaptersOpen, setIsChaptersOpen] = useState(false);
  const [isPlusOpen, setIsPlusOpen] = useState(false);
  const [plusTrigger, setPlusTrigger] = useState<PaywallTrigger>('menu');
  const [isAddLibraryOpen, setIsAddLibraryOpen] = useState(false);

  const openPlus = useCallback((trigger: PaywallTrigger) => {
    if (isRunningInTWA()) return;
    setPlusTrigger(trigger);
    setIsPlusOpen(true);
  }, []);
  const [shareRequest, setShareRequest] = useState<ShareStudioRequest | null>(null);
  const [importBanner, setImportBanner] = useState<ImportBanner | null>(null);

  const [user, setUser] = useState<GoodscrollUserProfile | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const userRef = useRef<GoodscrollUserProfile | null>(null);
  userRef.current = user;

  const hasUserInteractedWithReaderRef = useRef(false);
  const prevSettledIndexRef = useRef(0);
  const countedCardIdsRef = useRef<Set<string>>(new Set());
  const dailyToastTimerRef = useRef<number | null>(null);

  const pendingProgressWritesRef = useRef<Map<string, ReadingProgress>>(new Map());
  const progressWriteTimerRef = useRef<number | null>(null);
  const pendingRitualWriteRef = useRef<RitualState | null>(null);
  const ritualWriteTimerRef = useRef<number | null>(null);

  const flushPendingWrites = useCallback(() => {
    if (progressWriteTimerRef.current !== null) {
      window.clearTimeout(progressWriteTimerRef.current);
      progressWriteTimerRef.current = null;
    }
    if (pendingProgressWritesRef.current.size > 0) {
      const entries = Array.from(pendingProgressWritesRef.current.values());
      pendingProgressWritesRef.current.clear();
      for (const row of entries) {
        void goodscrollStorage.saveProgress(row);
        if (userRef.current) {
          void pushCloudProgress(userRef.current.uid, row);
        }
      }
    }

    if (ritualWriteTimerRef.current !== null) {
      window.clearTimeout(ritualWriteTimerRef.current);
      ritualWriteTimerRef.current = null;
    }
    if (pendingRitualWriteRef.current) {
      const nextRitual = pendingRitualWriteRef.current;
      pendingRitualWriteRef.current = null;
      saveLocalRitualState(nextRitual);
      if (userRef.current) {
        void pushCloudRitual(userRef.current.uid, nextRitual);
      }
    }
  }, []);

  useEffect(() => {
    const onPageHide = () => {
      flushPendingWrites();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      flushPendingWrites();
      if (dailyToastTimerRef.current !== null) {
        window.clearTimeout(dailyToastTimerRef.current);
      }
    };
  }, [flushPendingWrites]);

  useEffect(() => {
    const onPopState = () => {
      setViewMode(getInitialViewFromPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate persisted books, reading progress, highlights & restore active book at saved card
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const [loadedBooks, loadedProgress, loadedSaved] = await Promise.all([
        goodscrollStorage.getAllBooks(),
        goodscrollStorage.getAllProgress(),
        goodscrollStorage.getSavedCards(),
      ]);
      if (cancelled) return;

      setBooks(loadedBooks);
      setProgressMap(loadedProgress);
      setSavedCards(loadedSaved);
      if (loadedSaved.length > 0) {
        setShowHighlightHint(false);
      }

      // Restore active book and saved card position if reader hasn't been scrolled yet
      if (!hasUserInteractedWithReaderRef.current) {
        const chosenId = pickDefaultActiveBookId(loadedBooks, loadedProgress);
        const chosenBook = loadedBooks.find((b) => b.id === chosenId) ?? loadedBooks[0] ?? null;
        if (chosenBook) {
          const rawIdx = loadedProgress[chosenBook.id]?.cardIndex ?? 0;
          const clampedIdx = Math.max(0, Math.min(chosenBook.cards.length - 1, rawIdx));
          prevSettledIndexRef.current = clampedIdx;
          setActiveBookId(chosenBook.id);
          setActiveReaderIndex(clampedIdx);
          if (clampedIdx > 0) {
            setReaderJump((prev) => ({ index: clampedIdx, nonce: prev.nonce + 1 }));
          }
        }
      }

      const hasNonTerminalCardEnding = (book: CompiledBook) =>
        book.cards.some((card) => {
          const lastPara = card.paragraphs[card.paragraphs.length - 1]?.trim() ?? '';
          return /[;,]["”’')\]]*$/.test(lastPara);
        });

      const existingIds = new Set(
        loadedBooks
          .filter(
            (b) =>
              b.source !== 'starter' ||
              ((b.cards[0]?.wordCount ?? 0) >= 45 && !hasNonTerminalCardEnding(b))
          )
          .map((b) => b.id)
      );
      const missingStarters = STARTER_CLASSIC_SPECS.filter((s) => !existingIds.has(s.id));

      for (const spec of missingStarters) {
        if (cancelled) break;
        const compiled = await fetchAndCompileClassic(spec);
        if (cancelled) break;
        if (compiled) {
          await goodscrollStorage.saveImportedBook(compiled);
          setBooks((prev) => [...prev.filter((b) => b.id !== compiled.id), compiled]);
        }
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Observe optional Firebase Auth & bidirectionally merge guest local data <-> Firestore
  useEffect(() => {
    const unsub = observeGoodscrollAuth((profile) => {
      setUser(profile);
      if (!profile) return;

      void (async () => {
        const [localProgress, localSaved, cloud] = await Promise.all([
          goodscrollStorage.getAllProgress(),
          goodscrollStorage.getSavedCards(),
          pullCloudUserState(profile.uid),
        ]);
        const localRitual = loadLocalRitualState();
        const localSettings = goodscrollStorage.getSettings();

        if (cloud?.settings) {
          setSettings(cloud.settings);
        } else {
          void pushCloudSettings(profile.uid, localSettings);
        }

        const mergedRitual = cloud?.ritual
          ? mergeRitualStates(localRitual, cloud.ritual)
          : localRitual;
        saveLocalRitualState(mergedRitual);
        setRitual(mergedRitual);
        if (
          !cloud?.ritual ||
          Object.keys(localRitual.dailyCounts).length > 0 ||
          mergedRitual.updatedAt > (cloud.ritual.updatedAt ?? 0)
        ) {
          void pushCloudRitual(profile.uid, mergedRitual);
        }

        const {
          merged: mergedProgress,
          toSaveLocal: progressToSaveLocal,
          toPushCloud: progressToPushCloud,
        } = mergeGuestProgressMaps(localProgress, cloud?.progress ?? {});
        setProgressMap(mergedProgress);
        for (const row of progressToSaveLocal) {
          void goodscrollStorage.saveProgress(row);
        }
        for (const row of progressToPushCloud) {
          void pushCloudProgress(profile.uid, row);
        }

        const {
          merged: mergedSaved,
          toSaveLocal: savedToSaveLocal,
          toPushCloud: savedToPushCloud,
        } = mergeGuestSavedCards(localSaved, cloud?.savedCards ?? []);
        setSavedCards(mergedSaved);
        if (mergedSaved.length > 0) {
          setShowHighlightHint(false);
        }
        for (const item of savedToSaveLocal) {
          void goodscrollStorage.toggleSavedCard(item);
        }
        for (const item of savedToPushCloud) {
          void pushCloudSavedCard(profile.uid, item);
        }
      })();
    });

    return () => unsub();
  }, []);

  // Sync theme to document root & PWA theme-color meta
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.style.colorScheme = settings.theme === 'oled' ? 'dark' : 'light';
    const meta = document.getElementById('theme-color-meta');
    if (meta) {
      meta.setAttribute('content', THEME_HEX[settings.theme]);
    }
    goodscrollStorage.saveSettings(settings);
    if (userRef.current) {
      void pushCloudSettings(userRef.current.uid, settings);
    }
  }, [settings]);

  const importedBooksCount = useMemo(
    () => books.filter((b) => b.source === 'imported').length,
    [books]
  );

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) ?? books[0] ?? null,
    [books, activeBookId]
  );

  const savedIdSet = useMemo(() => new Set(savedCards.map((c) => c.id)), [savedCards]);

  const streakSummary = useMemo(
    () => computeForgivingStreak(ritual.dailyCounts, ritual.dailyGoal),
    [ritual.dailyCounts, ritual.dailyGoal]
  );

  const showImportNudge =
    viewMode === 'read' &&
    importedBooksCount === 0 &&
    !importNudgeDismissed &&
    sessionCardsSwiped >= 3;

  const dismissImportNudge = useCallback(() => {
    setImportNudgeDismissed(true);
    try {
      localStorage.setItem(IMPORT_NUDGE_SEEN_KEY, 'true');
    } catch {
      // Ignore
    }
  }, []);

  const dismissDailyCompleteToast = useCallback(() => {
    if (dailyToastTimerRef.current !== null) {
      window.clearTimeout(dailyToastTimerRef.current);
      dailyToastTimerRef.current = null;
    }
    setDailyCompleteToast(null);
  }, []);

  const registerCardReadForRitual = useCallback((card: StoryCard) => {
    if (countedCardIdsRef.current.has(card.id)) return;
    countedCardIdsRef.current.add(card.id);
    setSessionCardsSwiped((n) => n + 1);

    const todayKey = getLocalDateKey();

    setRitual((prev) => {
      const { nextState, justCompletedDailyRitual } = recordRitualCardSwipe(
        prev,
        card.estimatedSeconds,
        todayKey
      );

      // Debounce localStorage & Firestore ritual writes (500ms) so swiping stays 60fps
      pendingRitualWriteRef.current = nextState;
      if (ritualWriteTimerRef.current !== null) {
        window.clearTimeout(ritualWriteTimerRef.current);
      }
      ritualWriteTimerRef.current = window.setTimeout(() => {
        ritualWriteTimerRef.current = null;
        const pending = pendingRitualWriteRef.current;
        if (!pending) return;
        pendingRitualWriteRef.current = null;
        saveLocalRitualState(pending);
        if (userRef.current) {
          void pushCloudRitual(userRef.current.uid, pending);
        }
      }, 500);

      if (justCompletedDailyRitual && shouldShowDailyCompleteToast(todayKey)) {
        markDailyCompleteToastShown(todayKey);
        trackDailyGoalCompleted({
          daily_goal: nextState.dailyGoal,
          current_streak: nextState.currentStreak,
        });
        trackGoodscrollEvent('daily_ritual_completed', {
          streak: nextState.currentStreak,
          daily_goal: nextState.dailyGoal,
        });
        setDailyCompleteToast({ streak: nextState.currentStreak });
        if (dailyToastTimerRef.current !== null) {
          window.clearTimeout(dailyToastTimerRef.current);
        }
        dailyToastTimerRef.current = window.setTimeout(() => {
          dailyToastTimerRef.current = null;
          setDailyCompleteToast(null);
        }, 4500);
      }

      return nextState;
    });
  }, []);

  const updateDailyGoal = useCallback((newGoal: number) => {
    const clamped = Math.max(3, Math.min(100, Math.round(newGoal)));
    setRitual((prev) => {
      const computed = computeForgivingStreak(prev.dailyCounts, clamped);
      const next: RitualState = {
        ...prev,
        dailyGoal: clamped,
        currentStreak: computed.currentStreak,
        longestStreak: Math.max(prev.longestStreak, computed.longestStreak),
        updatedAt: Date.now(),
      };
      saveLocalRitualState(next);
      if (userRef.current) {
        void pushCloudRitual(userRef.current.uid, next);
      }
      return next;
    });
  }, []);

  const syncUrlToRoot = useCallback(() => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
  }, []);

  const navigateRoute = useCallback((path: string, mode: AppViewMode) => {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setViewMode(mode);
    setIsAppearanceOpen(false);
    setIsChaptersOpen(false);
    setIsPlusOpen(false);
    setIsAddLibraryOpen(false);
    if (mode !== 'read') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  const switchTopTab = useCallback(
    (tab: 'read' | 'library' | 'ritual') => {
      syncUrlToRoot();
      setViewMode(tab);
      setIsChromeVisible(true);
      setIsChaptersOpen(false);
      setIsAppearanceOpen(false);
      setIsPlusOpen(false);
      setIsAddLibraryOpen(false);
      if (tab !== 'read' && typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    },
    [syncUrlToRoot]
  );

  const persistProgressSilently = useCallback((book: CompiledBook, cardIndex: number) => {
    const percent =
      book.cards.length <= 1
        ? 100
        : Math.round((cardIndex / (book.cards.length - 1)) * 100);
    const nextProgress: ReadingProgress = {
      bookId: book.id,
      cardIndex,
      percent,
      updatedAt: Date.now(),
    };
    setProgressMap((prev) => {
      const existing = prev[book.id];
      if (existing && existing.cardIndex === cardIndex && existing.percent === percent) {
        return prev;
      }
      return { ...prev, [book.id]: nextProgress };
    });

    // Debounce IndexedDB & Firestore progress writes (500ms) so background saves never cause jank
    pendingProgressWritesRef.current.set(book.id, nextProgress);
    if (progressWriteTimerRef.current !== null) {
      window.clearTimeout(progressWriteTimerRef.current);
    }
    progressWriteTimerRef.current = window.setTimeout(() => {
      progressWriteTimerRef.current = null;
      const entries = Array.from(pendingProgressWritesRef.current.values());
      pendingProgressWritesRef.current.clear();
      for (const row of entries) {
        void goodscrollStorage.saveProgress(row);
        if (userRef.current) {
          void pushCloudProgress(userRef.current.uid, row);
        }
      }
    }, 500);
  }, []);

  const openBook = useCallback(
    (bookId: string, startCardIndex?: number) => {
      const targetBook = books.find((b) => b.id === bookId);
      if (!targetBook) return;

      syncUrlToRoot();
      hasUserInteractedWithReaderRef.current = true;
      const savedIndex = progressMap[bookId]?.cardIndex ?? 0;
      const clampedIndex = Math.max(
        0,
        Math.min(targetBook.cards.length - 1, startCardIndex ?? savedIndex)
      );

      prevSettledIndexRef.current = clampedIndex;
      setActiveBookId(bookId);
      setActiveReaderIndex(clampedIndex);
      setReaderJump((prev) => ({ index: clampedIndex, nonce: prev.nonce + 1 }));
      setViewMode('read');
      setIsChromeVisible(true);
      setIsChaptersOpen(false);
      setIsAppearanceOpen(false);
      setIsPlusOpen(false);
      setIsAddLibraryOpen(false);
    },
    [books, progressMap, syncUrlToRoot]
  );

  const jumpToReaderCard = useCallback(
    (cardIndex: number) => {
      if (!activeBook) return;
      hasUserInteractedWithReaderRef.current = true;
      const clamped = Math.max(0, Math.min(activeBook.cards.length - 1, cardIndex));
      prevSettledIndexRef.current = clamped;
      setActiveReaderIndex(clamped);
      setReaderJump((prev) => ({ index: clamped, nonce: prev.nonce + 1 }));
      setIsChaptersOpen(false);
    },
    [activeBook]
  );

  const recordReaderPosition = useCallback(
    (cardIndex: number) => {
      hasUserInteractedWithReaderRef.current = true;
      const movedForward = cardIndex > prevSettledIndexRef.current;
      prevSettledIndexRef.current = cardIndex;

      if (movedForward) {
        try {
          navigator.vibrate?.(8);
        } catch {
          // Silently ignore on unsupported platforms (iOS Safari / desktop)
        }
      }

      setActiveReaderIndex((prev) => (prev === cardIndex ? prev : cardIndex));
      if (!activeBook) return;
      const card = activeBook.cards[cardIndex];
      if (card) {
        registerCardReadForRitual(card);
        trackCardSettled();
      }
      persistProgressSilently(activeBook, cardIndex);
    },
    [activeBook, persistProgressSilently, registerCardReadForRitual]
  );

  const toggleSaveCard = useCallback(async (book: CompiledBook, card: StoryCard) => {
    const entry: SavedCardEntry = {
      id: `${book.id}:${card.id}`,
      bookId: book.id,
      bookTitle: book.title,
      bookAuthor: book.author,
      cardId: card.id,
      cardIndex: card.cardIndex,
      chapterTitle: card.chapterTitle,
      beat: card.beat,
      paragraphs: card.paragraphs,
      accentHex: book.palette.accentHex,
      savedAt: Date.now(),
    };
    const nowSaved = await goodscrollStorage.toggleSavedCard(entry);
    if (nowSaved) {
      trackHighlightSaved();
      setShowHighlightHint(false);
      try {
        localStorage.setItem(HIGHLIGHT_HINT_SEEN_KEY, 'true');
      } catch {
        // Ignore
      }
    }
    setSavedCards((prev) => {
      if (!nowSaved) {
        return prev.filter((item) => item.id !== entry.id);
      }
      return [entry, ...prev.filter((item) => item.id !== entry.id)];
    });
    if (userRef.current) {
      if (nowSaved) {
        void pushCloudSavedCard(userRef.current.uid, entry);
      } else {
        void removeCloudSavedCard(userRef.current.uid, entry.id);
      }
    }
  }, []);

  const openShareStudio = useCallback(
    (mode: ShareCardMode, book?: CompiledBook, cardIndex?: number) => {
      if (mode === 'ritual') {
        setShareRequest({
          book: book ?? activeBook ?? books[0],
          mode: 'ritual',
          progressPercent: 100,
        });
        return;
      }

      const target = book ?? activeBook ?? books[0];
      if (!target) return;
      const idx = cardIndex ?? progressMap[target.id]?.cardIndex ?? 0;
      const card = target.cards[idx] ?? target.cards[0];
      const progressPercent =
        progressMap[target.id]?.percent ??
        (target.cards.length <= 1 ? 100 : Math.round((idx / (target.cards.length - 1)) * 100));

      setShareRequest({
        book: target,
        card,
        mode,
        progressPercent,
      });
    },
    [activeBook, books, progressMap]
  );

  const saveBookAndJumpToRead = useCallback(
    async (book: CompiledBook) => {
      await goodscrollStorage.saveImportedBook(book);
      hasUserInteractedWithReaderRef.current = true;
      prevSettledIndexRef.current = 0;

      setBooks((prev) => [book, ...prev.filter((b) => b.id !== book.id)]);
      setImportNudgeDismissed(true);
      try {
        localStorage.setItem(IMPORT_NUDGE_SEEN_KEY, 'true');
      } catch {
        // Ignore
      }

      const startProgress: ReadingProgress = {
        bookId: book.id,
        cardIndex: 0,
        percent: book.cards.length <= 1 ? 100 : 0,
        updatedAt: Date.now(),
      };
      setProgressMap((prev) => ({ ...prev, [book.id]: startProgress }));
      void goodscrollStorage.saveProgress(startProgress);
      if (userRef.current) {
        void pushCloudProgress(userRef.current.uid, startProgress);
      }

      // Close sheets & transition directly to Card 1 in Read
      setActiveBookId(book.id);
      setActiveReaderIndex(0);
      setReaderJump((prev) => ({ index: 0, nonce: prev.nonce + 1 }));
      setIsAddLibraryOpen(false);
      setIsAppearanceOpen(false);
      setIsChaptersOpen(false);
      setIsPlusOpen(false);
      setIsChromeVisible(true);
      syncUrlToRoot();
      setViewMode('read');
    },
    [syncUrlToRoot]
  );

  const importBookFile = useCallback(
    async (file: File): Promise<boolean> => {
      if (importedBooksCount >= FREE_IMPORT_LIMIT) {
        trackUploadLimitHit();
        if (isRunningInTWA()) {
          throw new Error(`Free tier includes ${FREE_IMPORT_LIMIT} personal uploads.`);
        }
        setIsAddLibraryOpen(false);
        openPlus('upload_limit');
        return false;
      }

      setImportBanner({
        status: 'compiling',
        message: `Compiling "${file.name}" into paced cards…`,
      });

      try {
        const { book, telemetry } = await compileUploadedFile(file);
        trackBookAdded({ source: 'upload' });
        trackGoodscrollEvent('book_imported', {
          format: file.name.split('.').pop()?.toLowerCase() ?? 'unknown',
          chapters: telemetry.chapterCount,
          cards: telemetry.cardCount,
        });
        setImportBanner({
          status: 'success',
          message: `Compiled ${telemetry.chapterCount} chapter${telemetry.chapterCount === 1 ? '' : 's'} into ${telemetry.cardCount} paced cards in ${telemetry.compileMs}ms`,
          bookId: book.id,
          telemetry,
        });

        await saveBookAndJumpToRead(book);
        return true;
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unable to compile this file.';
        setImportBanner({
          status: 'error',
          message: msg,
        });
        throw new Error(msg);
      }
    },
    [importedBooksCount, openPlus, saveBookAndJumpToRead]
  );

  const importGutendexBook = useCallback(
    async (classic: GutendexBook): Promise<boolean> => {
      const existing = books.find((b) => b.id === classic.bookId);
      if (existing) {
        openBook(existing.id, 0);
        return true;
      }

      const { book, telemetry } = await fetchAndCompileGutendexBook(classic);
      trackBookAdded({ source: 'classic' });
      trackGoodscrollEvent('classic_added', {
        gutendex_id: classic.id,
        chapters: telemetry.chapterCount,
        cards: telemetry.cardCount,
      });
      await saveBookAndJumpToRead(book);
      return true;
    },
    [books, openBook, saveBookAndJumpToRead]
  );

  const importPastedText = useCallback(
    async (rawText: string, optionalTitle?: string): Promise<boolean> => {
      const cleaned = rawText
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!cleaned) {
        throw new Error('Paste some text before starting.');
      }

      const explicitTitle = optionalTitle?.replace(/\s+/g, ' ').trim();
      const firstSentenceWords = cleaned
        .replace(/\s+/g, ' ')
        .split(' ')
        .filter(Boolean)
        .slice(0, 6)
        .join(' ')
        .replace(/[,;:—–-]+$/, '')
        .trim();

      const resolvedTitle =
        explicitTitle ||
        (firstSentenceWords.length > 44
          ? `${firstSentenceWords.slice(0, 41).trim()}…`
          : firstSentenceWords) ||
        'Pasted Note';

      const uniqueSuffix = Date.now().toString(36).slice(-4);
      const { book, telemetry } = compileTextBook(cleaned, {
        id: slugifyBookId(resolvedTitle, 'pasted', uniqueSuffix),
        title: resolvedTitle,
        author: 'Pasted Note',
        genre: 'Essay',
        source: 'pasted',
      });

      trackBookAdded({ source: 'paste' });
      trackGoodscrollEvent('pasted_text_imported', {
        cards: telemetry.cardCount,
        words: telemetry.totalWords,
      });

      await saveBookAndJumpToRead(book);
      return true;
    },
    [saveBookAndJumpToRead]
  );

  const deleteImportedBook = useCallback(
    async (bookId: string) => {
      await goodscrollStorage.deleteImportedBook(bookId);
      setBooks((prev) => {
        const remaining = prev.filter((b) => b.id !== bookId);
        if (activeBookId === bookId) {
          const fallbackId = pickDefaultActiveBookId(remaining, progressMap);
          setActiveBookId(fallbackId);
          setActiveReaderIndex(0);
        }
        return remaining;
      });
    },
    [activeBookId, progressMap]
  );

  const signInGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code !== 'auth/popup-closed-by-user') {
        setAuthError('Sign-in unavailable right now — local reading remains active.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutGoogle = useCallback(async () => {
    await signOutGoogleAccount();
    setAuthError(null);
  }, []);

  const dismissImportBanner = useCallback(() => {
    setImportBanner(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  return {
    books,
    importedBooksCount,
    progressMap,
    savedCards,
    savedIdSet,
    settings,
    ritual,
    streakSummary,
    dailyCompleteToast,
    showHighlightHint,
    showImportNudge,
    viewMode,
    activeBook,
    activeReaderIndex,
    readerJump,
    isChromeVisible,
    isAppearanceOpen,
    isChaptersOpen,
    isPlusOpen,
    plusTrigger,
    isAddLibraryOpen,
    shareRequest,
    importBanner,
    user,
    authBusy,
    authError,
    dismissImportNudge,
    dismissDailyCompleteToast,
    setIsChromeVisible,
    setIsAppearanceOpen,
    setIsChaptersOpen,
    setIsPlusOpen,
    openPlus,
    setIsAddLibraryOpen,
    setShareRequest,
    updateSettings,
    updateDailyGoal,
    openBook,
    switchTopTab,
    navigateRoute,
    jumpToReaderCard,
    recordReaderPosition,
    toggleSaveCard,
    openShareStudio,
    importBookFile,
    importGutendexBook,
    importPastedText,
    deleteImportedBook,
    signInGoogle,
    signOutGoogle,
    dismissImportBanner,
  };
}
