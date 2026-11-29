import { useCallback, useEffect } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { FREE_IMPORT_LIMIT, useGoodscrollStore } from '@/hooks/useGoodscrollStore';
import { trackAppOpened } from '@/lib/analytics';
import { GlassTopBar } from '@/components/GlassTopBar';
import { VerticalReel } from '@/components/VerticalReel';
import { StoryCardView } from '@/components/StoryCardView';
import { ReadBottomDock } from '@/components/ReadBottomDock';
import { AppearanceSheet } from '@/components/AppearanceSheet';
import { ChapterSheet } from '@/components/ChapterSheet';
import { ShareStudioSheet } from '@/components/ShareStudioSheet';
import { GoodscrollPlusSheet } from '@/components/GoodscrollPlusSheet';
import { AddToLibrarySheet } from '@/components/AddToLibrarySheet';
import { LibraryView } from '@/components/LibraryView';
import { RitualView } from '@/components/RitualView';
import { AboutLandingPage } from '@/components/AboutLandingPage';
import { LegalPage } from '@/components/LegalPage';

export function App() {
  const {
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
  } = useGoodscrollStore();

  useEffect(() => {
    const isStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
        (window.navigator as { standalone?: boolean }).standalone === true);
    trackAppOpened({
      is_standalone: isStandalone,
      theme: settings.theme,
    });
    // Fire once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeReaderCard =
    activeBook && activeBook.cards[activeReaderIndex]
      ? activeBook.cards[activeReaderIndex]
      : activeBook?.cards[0] ?? null;

  const dailyProgressPercent = Math.min(
    100,
    (streakSummary.todayCount / Math.max(1, ritual.dailyGoal)) * 100
  );

  const handleUserScrollStart = useCallback(() => {
    setIsChromeVisible(false);
  }, [setIsChromeVisible]);

  const handleCenterTap = useCallback(() => {
    setIsChromeVisible((prev) => !prev);
  }, [setIsChromeVisible]);

  if (viewMode === 'privacy' || viewMode === 'terms') {
    return (
      <LegalPage
        kind={viewMode}
        onBack={() => switchTopTab('library')}
        onSwitchKind={(next) => navigateRoute(`/${next}`, next)}
      />
    );
  }

  if (viewMode === 'about') {
    return (
      <>
        <div className="folio-paper-grain" aria-hidden="true" />
        <AboutLandingPage
          settings={settings}
          onUpdateTheme={(theme) => updateSettings({ theme })}
          onStartReading={() => switchTopTab('read')}
          onOpenLibrary={() => switchTopTab('library')}
          onOpenPrivacy={() => navigateRoute('/privacy', 'privacy')}
          onOpenTerms={() => navigateRoute('/terms', 'terms')}
        />
      </>
    );
  }

  return (
    <div
      className={`w-full bg-[var(--bg-canvas)] text-[var(--ink-primary)] relative ${
        viewMode === 'read' ? 'h-dvh h-[100svh] overflow-hidden' : 'min-h-dvh'
      }`}
    >
      {/* Ultra-subtle tactile paper grain on Warm Paper & Sepia */}
      <div className="folio-paper-grain" aria-hidden="true" />

      {/* 2px Daily-Goal Progress Hairline pinned flush to top edge of Read viewport */}
      {viewMode === 'read' && (
        <div
          className="fixed top-0 inset-x-0 h-[2px] z-40 pointer-events-none"
          style={{ backgroundColor: 'var(--ritual-track-bg)' }}
          aria-label={`Daily reading goal ${Math.round(dailyProgressPercent)}%`}
        >
          <div
            className="h-full"
            style={{
              width: `${dailyProgressPercent}%`,
              backgroundColor: '#D97736',
              opacity: streakSummary.todayGoalMet ? 0.5 : 1,
              transition: 'width 300ms ease-out, opacity 300ms ease-out',
            }}
          />
        </div>
      )}

      <GlassTopBar
        viewMode={viewMode}
        visible={isChromeVisible}
        todayGoalMet={streakSummary.todayGoalMet}
        onSelectTab={switchTopTab}
      />

      {/* Non-Blocking "Daily Ritual Complete" Floating Pill Toast */}
      {dailyCompleteToast && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-40 animate-folio-sheet pointer-events-none px-4 flex justify-center"
          style={{ top: 'calc(max(14px, env(safe-area-inset-top)) + 50px)' }}
          role="status"
          aria-live="polite"
        >
          <button
            type="button"
            onClick={() => {
              dismissDailyCompleteToast();
              switchTopTab('ritual');
            }}
            className="pointer-events-auto h-9 px-3.5 rounded-full inline-flex items-center gap-2 font-ui text-[12.5px] font-medium text-[var(--ink-primary)] whitespace-nowrap transition-transform active:scale-96 cursor-pointer"
            style={{
              backgroundColor: 'var(--toast-bg)',
              border: '1px solid var(--toast-border)',
              boxShadow: 'var(--toast-shadow)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor: '#D97736',
                boxShadow: '0 0 8px rgba(217, 119, 54, 0.7)',
              }}
            />
            <span>Daily ritual complete · {dailyCompleteToast.streak}d</span>
            <span className="font-semibold text-[#D97736] pl-0.5">View →</span>
          </button>
        </div>
      )}

      {/* First-Session Conversion Nudge (After 3 swipes for new users without imported books) */}
      {showImportNudge && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-30 animate-folio-sheet px-4 w-full max-w-[520px] flex justify-center pointer-events-none"
          style={{ bottom: 'calc(92px + env(safe-area-inset-bottom))' }}
        >
          <div
            className="pointer-events-auto pl-4 pr-2 py-2 rounded-full inline-flex items-center gap-2.5 text-[#F2F0EC]"
            style={{
              backgroundColor: 'rgba(16, 16, 20, 0.92)',
              backdropFilter: 'blur(24px)',
              border: '1px solid rgba(217, 119, 54, 0.32)',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.48)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                dismissImportNudge();
                switchTopTab('library');
                setIsAddLibraryOpen(true);
              }}
              className="font-ui text-[12.5px] font-medium inline-flex items-center gap-1.5 hover:opacity-85 transition-opacity cursor-pointer"
            >
              <span>Ready to read your own books?</span>
              <span className="text-[#E49B71] font-semibold inline-flex items-center gap-0.5">
                Add to Library
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
            <button
              type="button"
              onClick={dismissImportNudge}
              aria-label="Dismiss import tip"
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-[#F2F0EC] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* VIEW 1: UNIFIED LINEAR READ VIEW */}
      {viewMode === 'read' && activeBook && activeReaderCard && (
        <>
          <VerticalReel
            key={`read-reel-${activeBook.id}`}
            totalCount={activeBook.cards.length}
            activeIndex={activeReaderIndex}
            jumpCommand={readerJump}
            getItemKey={(index) => `${activeBook.id}-${index}`}
            onActiveIndexChange={recordReaderPosition}
            onUserScrollStart={handleUserScrollStart}
            onCenterTap={handleCenterTap}
            renderCard={(index, isActive) => {
              const card = activeBook.cards[index];
              if (!card) return null;
              const saveKey = `${activeBook.id}:${card.id}`;
              const nextChapter = activeBook.chapters[card.chapterIndex + 1];
              return (
                <StoryCardView
                  key={card.id}
                  book={activeBook}
                  card={card}
                  settings={settings}
                  isActive={isActive}
                  isSaved={savedIdSet.has(saveKey)}
                  isLastInBook={index === activeBook.cards.length - 1}
                  showHighlightHint={showHighlightHint && index === 0}
                  nextChapterTitle={nextChapter?.title}
                  onToggleSave={toggleSaveCard}
                  onShareCard={(book, c, shareMode) =>
                    openShareStudio(shareMode, book, c.cardIndex)
                  }
                />
              );
            }}
          />

          <ReadBottomDock
            book={activeBook}
            card={activeReaderCard}
            isSaved={savedIdSet.has(`${activeBook.id}:${activeReaderCard.id}`)}
            onOpenChapters={() => setIsChaptersOpen(true)}
            onOpenAppearance={() => setIsAppearanceOpen(true)}
            onToggleSave={(book, card) => void toggleSaveCard(book, card)}
            onShareCard={(book, card, shareMode) =>
              openShareStudio(shareMode, book, card.cardIndex)
            }
          />
        </>
      )}

      {/* VIEW 2: LIBRARY & HIGHLIGHTS */}
      {viewMode === 'library' && (
        <LibraryView
          books={books}
          progressMap={progressMap}
          savedCards={savedCards}
          importBanner={importBanner}
          user={user}
          authBusy={authBusy}
          authError={authError}
          importedCount={importedBooksCount}
          freeLimit={FREE_IMPORT_LIMIT}
          onOpenBook={(bookId, cardIndex) => openBook(bookId, cardIndex)}
          onOpenAddLibrary={() => setIsAddLibraryOpen(true)}
          onImportFile={(file) => {
            void importBookFile(file).catch(() => {});
          }}
          onDeleteImportedBook={(bookId) => void deleteImportedBook(bookId)}
          onDismissBanner={dismissImportBanner}
          onSignInGoogle={() => void signInGoogle()}
          onSignOutGoogle={() => void signOutGoogle()}
          onShareBook={openShareStudio}
          onOpenPlus={() => setIsPlusOpen(true)}
          onOpenAbout={() => navigateRoute('/about', 'about')}
          onOpenPrivacy={() => navigateRoute('/privacy', 'privacy')}
          onOpenTerms={() => navigateRoute('/terms', 'terms')}
        />
      )}

      {/* VIEW 3: FULL-PAGE READING RITUAL */}
      {viewMode === 'ritual' && (
        <RitualView
          ritual={ritual}
          summary={streakSummary}
          theme={settings.theme}
          onUpdateGoal={updateDailyGoal}
          onShareRitual={() => openShareStudio('ritual')}
          onContinueReading={() => switchTopTab('read')}
        />
      )}

      {/* EDITORIAL MODAL SHEETS */}
      <AppearanceSheet
        open={isAppearanceOpen}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setIsAppearanceOpen(false)}
      />

      <ChapterSheet
        open={isChaptersOpen}
        book={activeBook}
        activeChapterIndex={activeReaderCard?.chapterIndex ?? 0}
        onSelectChapter={jumpToReaderCard}
        onClose={() => setIsChaptersOpen(false)}
      />

      <ShareStudioSheet
        open={shareRequest !== null}
        book={shareRequest?.book}
        card={shareRequest?.card}
        ritual={ritual}
        initialMode={shareRequest?.mode ?? 'quote'}
        progressPercent={shareRequest?.progressPercent ?? 0}
        onClose={() => setShareRequest(null)}
      />

      <GoodscrollPlusSheet
        open={isPlusOpen}
        importedCount={importedBooksCount}
        freeLimit={FREE_IMPORT_LIMIT}
        onOpenPrivacy={() => navigateRoute('/privacy', 'privacy')}
        onOpenTerms={() => navigateRoute('/terms', 'terms')}
        onClose={() => setIsPlusOpen(false)}
      />

      <AddToLibrarySheet
        open={isAddLibraryOpen}
        existingBooks={books}
        importedCount={importedBooksCount}
        freeLimit={FREE_IMPORT_LIMIT}
        onClose={() => setIsAddLibraryOpen(false)}
        onAddClassic={importGutendexBook}
        onUploadFile={importBookFile}
        onPasteText={importPastedText}
        onOpenPlus={() => setIsPlusOpen(true)}
      />
    </div>
  );
}

export default App;
