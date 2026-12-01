import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  LogOut,
  Plus,
  Quote,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CompiledBook,
  ReadingProgress,
  SavedCardEntry,
} from '@/types/folio';
import type { ImportBanner } from '@/hooks/useGoodscrollStore';
import type { GoodscrollUserProfile } from '@/services/firebaseSync';
import type { ShareCardMode } from '@/utils/shareCardRenderer';
import { BookCover } from '@/components/BookCover';
import { isRunningInTWA } from '@/lib/analytics';

interface LibraryViewProps {
  books: CompiledBook[];
  progressMap: Record<string, ReadingProgress>;
  savedCards: SavedCardEntry[];
  importBanner: ImportBanner | null;
  user: GoodscrollUserProfile | null;
  authBusy: boolean;
  authError: string | null;
  importedCount: number;
  freeLimit: number;
  onOpenBook: (bookId: string, cardIndex?: number) => void;
  onOpenAddLibrary: () => void;
  onImportFile: (file: File) => void;
  onDeleteImportedBook: (bookId: string) => void;
  onDismissBanner: () => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onShareBook: (mode: ShareCardMode, book: CompiledBook, cardIndex?: number) => void;
  onOpenPlus: () => void;
  onOpenAbout: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

export function LibraryView({
  books,
  progressMap,
  savedCards,
  importBanner,
  user,
  authBusy,
  authError,
  importedCount,
  freeLimit,
  onOpenBook,
  onOpenAddLibrary,
  onImportFile,
  onDeleteImportedBook,
  onDismissBanner,
  onSignInGoogle,
  onSignOutGoogle,
  onShareBook,
  onOpenPlus,
  onOpenAbout,
  onOpenPrivacy,
  onOpenTerms,
}: LibraryViewProps) {
  const [section, setSection] = useState<'shelf' | 'highlights'>('shelf');
  const [isDragging, setIsDragging] = useState(false);

  const hasUserAddedBooks = books.some((b) => b.source !== 'starter');

  const continueReading = books
    .filter((b) => progressMap[b.id] && progressMap[b.id].cardIndex > 0)
    .sort((a, b) => (progressMap[b.id]?.updatedAt ?? 0) - (progressMap[a.id]?.updatedAt ?? 0));

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onImportFile(fileList[0]);
  };

  return (
    <main
      className="min-h-dvh w-full pb-20 px-5 sm:px-8 relative z-10"
      style={{
        paddingTop: 'calc(max(14px, calc(env(safe-area-inset-top, 0px) + 6px)) + 68px)',
        paddingBottom: 'calc(48px + env(safe-area-inset-bottom, 0px))',
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
    >
      <div className="max-w-[680px] mx-auto space-y-7">
        {/* Header & Add to Library Action */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
          <div>
            <h1 className="font-editorial text-[34px] leading-tight tracking-[-0.025em] font-medium text-[var(--ink-primary)]">
              Library
            </h1>
            <p className="font-ui text-[13.5px] text-[var(--ink-secondary)] mt-1">
              Browse free classics, upload an EPUB, or paste any text.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isRunningInTWA() && (
              <button
                type="button"
                onClick={onOpenPlus}
                className="h-10 px-3.5 rounded-full font-ui text-[13px] font-medium flex items-center gap-1.5 transition-transform active:scale-96 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D97745]" />
                <span>Goodscroll+ · {importedCount}/{freeLimit}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAddLibrary}
              className="h-10 px-4 rounded-full font-ui text-[13.5px] font-medium flex items-center gap-1.5 transition-transform active:scale-96 cursor-pointer shadow-sm"
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-ink)',
              }}
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} />
              <span>Add to Library</span>
            </button>
          </div>
        </div>

        {/* Clean, Quiet Optional Account Bar (no redundant sync-status clutter) */}
        <div
          className="rounded-[20px] px-4 py-3 flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          {user ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? 'Profile'}
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center font-ui text-[13px] font-semibold shrink-0"
                    style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
                  >
                    {(user.displayName || user.email || 'G')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-ui text-[13.5px] font-medium text-[var(--ink-primary)] truncate">
                    {user.displayName || user.email}
                  </p>
                  {user.email && user.displayName && (
                    <p className="font-ui text-[11.5px] text-[var(--ink-secondary)] truncate">
                      {user.email}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="h-8 px-3 rounded-full font-ui text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <Cloud className="w-4 h-4 text-[var(--ink-secondary)] shrink-0" />
                <div className="min-w-0">
                  <p className="font-ui text-[13px] font-medium text-[var(--ink-primary)] truncate">
                    Sync across devices
                  </p>
                  <p className="font-ui text-[13px] text-[var(--ink-caption)] truncate">
                    {authError || 'Optional Google sign-in'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignInGoogle}
                className="h-8 px-3.5 rounded-full font-ui text-[12.5px] font-medium shrink-0 transition-transform active:scale-96 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--ink-primary)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                }}
              >
                {authBusy ? 'Signing in…' : 'Sign in'}
              </button>
            </>
          )}
        </div>

        {/* Live Compilation Feedback Banner */}
        {importBanner && (
          <div className="liquid-glass rounded-[20px] p-4 flex items-center justify-between gap-3 animate-folio-sheet">
            <div className="flex items-center gap-3 min-w-0">
              {importBanner.status === 'success' && (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              )}
              <p className="font-ui text-[13.5px] text-[var(--ink-primary)] leading-snug">
                {importBanner.message}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {importBanner.status === 'success' && importBanner.bookId && (
                <button
                  type="button"
                  onClick={() => {
                    const id = importBanner.bookId!;
                    onDismissBanner();
                    onOpenBook(id, 0);
                  }}
                  className="h-8 px-3 rounded-full font-ui text-[12.5px] font-medium flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--cta-bg)',
                    color: 'var(--cta-ink)',
                  }}
                >
                  <span>Read</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onDismissBanner}
                aria-label="Dismiss message"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Drag-and-Drop Overlay */}
        {isDragging && (
          <div
            className="fixed inset-4 z-50 rounded-[32px] liquid-glass-strong flex flex-col items-center justify-center gap-3 border-2 border-dashed pointer-events-none"
            style={{ borderColor: 'var(--ink-primary)' }}
          >
            <Upload className="w-9 h-9 text-[var(--ink-primary)]" />
            <p className="font-editorial text-[24px] text-[var(--ink-primary)]">
              Drop book into Goodscroll
            </p>
            <p className="font-ui text-[13px] text-[var(--ink-secondary)]">
              Supports EPUB, TXT, and MD files (up to 25 MB)
            </p>
          </div>
        )}

        {/* Section Switcher: All Books vs Highlights */}
        <div
          className="inline-flex p-1 rounded-full"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          <button
            type="button"
            onClick={() => setSection('shelf')}
            className="h-8 px-4 rounded-full font-ui text-[13px] font-medium transition-all cursor-pointer"
            style={
              section === 'shelf'
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-primary)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                  }
                : { color: 'var(--ink-secondary)' }
            }
          >
            All Books ({books.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('highlights')}
            className="h-8 px-4 rounded-full font-ui text-[13px] font-medium flex items-center gap-1.5 transition-all cursor-pointer"
            style={
              section === 'highlights'
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-primary)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                  }
                : { color: 'var(--ink-secondary)' }
            }
          >
            <Quote className="w-3.5 h-3.5" />
            <span>Highlights ({savedCards.length})</span>
          </button>
        </div>

        {section === 'shelf' ? (
          <div className="space-y-9">
            {/* Continue Reading Strip */}
            {continueReading.length > 0 && (
              <section className="space-y-3.5">
                <h2 className="font-ui text-[12px] font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)]">
                  Continue Reading
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {continueReading.slice(0, 4).map((book) => {
                    const prog = progressMap[book.id];
                    const shareMode: ShareCardMode = prog.percent >= 98 ? 'finished' : 'reading';
                    return (
                      <div
                        key={book.id}
                        className="p-3 rounded-[20px] flex items-center gap-3 relative"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenBook(book.id)}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left transition-transform active:scale-[0.99] cursor-pointer"
                        >
                          <BookCover book={book} size="sm" />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="font-editorial text-[16px] font-medium leading-tight text-[var(--ink-primary)] truncate">
                              {book.title}
                            </p>
                            <p className="font-ui text-[12px] text-[var(--ink-secondary)] truncate">
                              {book.author}
                            </p>
                            <div className="flex items-center gap-2 pt-0.5">
                              <div
                                className="flex-1 h-[3px] rounded-full overflow-hidden"
                                style={{ backgroundColor: 'var(--hairline)' }}
                              >
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.max(4, prog.percent)}%`,
                                    backgroundColor: book.palette.accentHex,
                                  }}
                                />
                              </div>
                              <span className="font-ui text-[13px] tabular-nums text-[var(--ink-caption)] shrink-0">
                                {prog.percent}%
                              </span>
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onShareBook(shareMode, book, prog.cardIndex)}
                          aria-label={`Share ${book.title} progress`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Editorial Shelf Grid */}
            <section className="space-y-4">
              <h2 className="font-ui text-[12px] font-semibold tracking-[0.12em] uppercase text-[var(--ink-muted)]">
                {hasUserAddedBooks ? 'Your Books & Starter Classics' : 'Optional Starter Classics'}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-7">
                {books.map((book) => {
                  const prog = progressMap[book.id];
                  return (
                    <div key={book.id} className="group flex flex-col gap-2.5 relative">
                      <button
                        type="button"
                        onClick={() => onOpenBook(book.id)}
                        className="w-full text-left transition-transform duration-200 group-hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                      >
                        <BookCover book={book} size="md" />
                      </button>

                      {book.source !== 'starter' && (
                        <button
                          type="button"
                          onClick={() => onDeleteImportedBook(book.id)}
                          aria-label={`Remove ${book.title}`}
                          className="absolute top-2 right-2 w-7 h-7 rounded-full liquid-glass flex items-center justify-center text-[var(--ink-primary)] opacity-85 hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <div className="space-y-0.5 px-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-ui text-[14px] font-semibold leading-snug text-[var(--ink-primary)] truncate">
                            {book.title}
                          </p>
                          {prog && prog.percent > 0 && (
                            <span className="font-ui text-[13px] tabular-nums text-[var(--ink-caption)] shrink-0">
                              {prog.percent}%
                            </span>
                          )}
                        </div>
                        <p className="font-ui text-[12px] text-[var(--ink-secondary)] truncate">
                          {book.author}
                        </p>
                        <p className="font-ui text-[11px] text-[var(--ink-muted)]">
                          {book.cards.length} cards · {book.estimatedMinutes} min
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          /* Highlights Vault */
          <section className="space-y-3.5">
            {savedCards.length === 0 ? (
              <div
                className="rounded-[24px] p-10 text-center space-y-2"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              >
                <Quote className="w-6 h-6 mx-auto text-[var(--ink-muted)]" />
                <p className="font-editorial text-[20px] text-[var(--ink-primary)]">
                  No highlights yet
                </p>
                <p className="font-ui text-[13px] text-[var(--ink-secondary)] max-w-[300px] mx-auto">
                  Double-tap any card or tap the bookmark icon while reading to collect favorite passages to revisit or share anytime.
                </p>
              </div>
            ) : (
              savedCards.map((entry) => {
                const matchedBook = books.find((b) => b.id === entry.bookId);
                return (
                  <div
                    key={entry.id}
                    className="p-5 rounded-[22px] space-y-3"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenBook(entry.bookId, entry.cardIndex)}
                      className="w-full text-left space-y-2 cursor-pointer"
                    >
                      {entry.paragraphs.map((p, idx) => (
                        <p
                          key={idx}
                          className={`font-editorial text-[18px] leading-[1.55] text-[var(--ink-primary)] ${
                            entry.beat === 'pullquote' ? 'italic' : ''
                          }`}
                        >
                          {p}
                        </p>
                      ))}
                    </button>
                    <div className="flex items-center justify-between pt-1 gap-3">
                      <p className="font-ui text-[12px] text-[var(--ink-secondary)] truncate">
                        <span className="font-medium text-[var(--ink-primary)]">
                          {entry.bookTitle}
                        </span>{' '}
                        · {entry.bookAuthor}
                      </p>
                      <div className="flex items-center gap-3 shrink-0">
                        {matchedBook && (
                          <button
                            type="button"
                            onClick={() => onShareBook('quote', matchedBook, entry.cardIndex)}
                            className="font-ui text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Share</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenBook(entry.bookId, entry.cardIndex)}
                          className="font-ui text-[12px] font-medium flex items-center gap-1 cursor-pointer"
                          style={{ color: '#D97745' }}
                        >
                          <span>Jump</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* Minimal Goodscroll Legal & About Footer */}
        <footer
          className="pt-8 border-t flex flex-wrap items-center justify-between gap-3 text-[12px] font-ui text-[var(--ink-muted)]"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <span className="font-editorial text-[15px] text-[var(--ink-secondary)]">
            Goodscroll
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenAbout}
              className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={onOpenTerms}
              className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              Terms
            </button>
          </div>
        </footer>
      </div>
    </main>
  );
}
