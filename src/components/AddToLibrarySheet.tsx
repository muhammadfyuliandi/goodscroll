import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookUp,
  Check,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { CompiledBook } from '@/types/folio';
import {
  GUTENDEX_CATEGORIES,
  searchGutendexBooks,
  type GutendexBook,
  type GutendexCategory,
} from '@/services/gutendexService';
import { generateBookPalette } from '@/engine/palette';
import { countWords } from '@/engine/cardPacer';
import { MAX_UPLOAD_BYTES } from '@/engine/compiler';
import { isRunningInTWA } from '@/lib/analytics';

type SheetTab = 'classics' | 'upload' | 'paste';

interface AddToLibrarySheetProps {
  open: boolean;
  existingBooks: CompiledBook[];
  importedCount: number;
  freeLimit: number;
  onClose: () => void;
  onAddClassic: (book: GutendexBook) => Promise<boolean>;
  onUploadFile: (file: File) => Promise<boolean>;
  onPasteText: (text: string, title?: string) => Promise<boolean>;
  onOpenPlus: () => void;
}

const TAB_ITEMS: Array<{ id: SheetTab; label: string }> = [
  { id: 'classics', label: 'Classics' },
  { id: 'upload', label: 'Upload' },
  { id: 'paste', label: 'Paste' },
];

function ClassicCoverThumb({ book }: { book: GutendexBook }) {
  const [failed, setFailed] = useState(false);
  const palette = useMemo(
    () => generateBookPalette(book.title, book.author, book.genre),
    [book.title, book.author, book.genre]
  );

  const showImg = Boolean(book.coverUrl && !failed);

  return (
    <div
      className="w-[44px] h-[62px] rounded-[10px] overflow-hidden shrink-0 relative select-none"
      style={{
        backgroundColor: palette.coverBg,
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.16), inset 0 0 0 0.5px rgba(255,255,255,0.16)',
      }}
    >
      {showImg ? (
        <img
          src={book.coverUrl}
          alt={book.title}
          loading="lazy"
          className="w-full h-full object-cover object-center block"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className="w-full h-full p-2 flex flex-col justify-between"
          style={{
            backgroundImage: `linear-gradient(155deg, hsla(${palette.accentHue}, 46%, 46%, 0.44) 0%, ${palette.coverBg} 74%)`,
          }}
        >
          <span
            className="w-2.5 h-[2px] rounded-full opacity-90"
            style={{ backgroundColor: palette.accentHex }}
          />
          <div className="space-y-1 opacity-75">
            <span
              className="block w-full h-[2px] rounded-full"
              style={{ backgroundColor: palette.coverInk }}
            />
            <span
              className="block w-2/3 h-[2px] rounded-full opacity-60"
              style={{ backgroundColor: palette.coverInk }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function AddToLibrarySheet({
  open,
  existingBooks,
  importedCount,
  freeLimit,
  onClose,
  onAddClassic,
  onUploadFile,
  onPasteText,
  onOpenPlus,
}: AddToLibrarySheetProps) {
  const [activeTab, setActiveTab] = useState<SheetTab>('classics');

  // Tab 1: Classics (Gutendex)
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState<GutendexCategory>('popular');
  const [results, setResults] = useState<GutendexBook[]>([]);
  const [isLoadingClassics, setIsLoadingClassics] = useState(false);
  const [classicsError, setClassicsError] = useState<string | null>(null);
  const [addingClassicId, setAddingClassicId] = useState<number | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  // Tab 2: Upload
  const [isDropActive, setIsDropActive] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Tab 3: Paste
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteBody, setPasteBody] = useState('');
  const [isCompilingPaste, setIsCompilingPaste] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  const existingBookIds = useMemo(
    () => new Set(existingBooks.map((b) => b.id)),
    [existingBooks]
  );

  const pasteWordCount = useMemo(() => countWords(pasteBody), [pasteBody]);
  const pasteMinutes = pasteWordCount > 0 ? Math.max(1, Math.round(pasteWordCount / 220)) : 0;

  // Escape key closes sheet cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Debounce Gutendex search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Fetch Gutendex catalog whenever sheet is open on Classics tab
  useEffect(() => {
    if (!open || activeTab !== 'classics') return;

    const controller = new AbortController();
    let cancelled = false;

    async function load() {
      setIsLoadingClassics(true);
      setClassicsError(null);
      try {
        const items = await searchGutendexBooks(debouncedQuery, category, controller.signal);
        if (!cancelled) {
          setResults(items);
        }
      } catch (err) {
        if (!cancelled && !controller.signal.aborted) {
          setClassicsError(
            err instanceof Error ? err.message : 'Unable to reach free classics right now.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingClassics(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, activeTab, debouncedQuery, category, retryNonce]);

  if (!open) return null;

  const activeTabIndex = TAB_ITEMS.findIndex((t) => t.id === activeTab);

  const handleClassicAdd = async (book: GutendexBook) => {
    if (addingClassicId !== null) return;
    setAddingClassicId(book.id);
    setClassicsError(null);
    try {
      await onAddClassic(book);
    } catch (err) {
      setClassicsError(
        err instanceof Error ? err.message : 'Unable to import this classic right now.'
      );
    } finally {
      setAddingClassicId(null);
    }
  };

  const handleSelectedFile = async (file: File | undefined) => {
    if (!file || isUploading) return;
    setUploadError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['epub', 'txt', 'md', 'markdown'].includes(ext)) {
      setUploadError('Please choose a clean reflowable .epub, .txt, or .md file.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('File is larger than 25 MB. Please select a smaller file.');
      return;
    }

    setIsUploading(true);
    try {
      await onUploadFile(file);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to compile this file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleStartPastedReading = async () => {
    if (isCompilingPaste || pasteWordCount === 0) return;
    setPasteError(null);
    setIsCompilingPaste(true);
    try {
      await onPasteText(pasteBody, pasteTitle);
      setPasteTitle('');
      setPasteBody('');
    } catch (err) {
      setPasteError(err instanceof Error ? err.message : 'Unable to prepare this text.');
    } finally {
      setIsCompilingPaste(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-black/55 backdrop-blur-[6px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add to Library"
    >
      <div
        className="add-library-sheet animate-folio-sheet w-full max-w-[540px] max-h-[85dvh] h-[85dvh] sm:h-[76dvh] rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Centered Drag Handle (36px x 4px) */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            className="w-9 h-1 rounded-full opacity-30"
            style={{ backgroundColor: 'var(--ink-muted)' }}
            aria-hidden="true"
          />
        </div>

        {/* Sheet Header + Segmented Pill Control */}
        <div className="px-5 pt-1.5 pb-3.5 space-y-3.5 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-editorial text-[23px] leading-tight tracking-[-0.02em] font-medium text-[var(--ink-primary)]">
              Add to Library
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Add to Library"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Sleek Spring-Sliding Segmented Pill (matches Flow | Library switcher) */}
          <div
            role="tablist"
            aria-label="Import source"
            className="relative p-1 rounded-full grid grid-cols-3"
            style={{ backgroundColor: 'var(--sheet-input-bg)' }}
          >
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-1 w-[calc(33.3333%-2.67px)] rounded-full transition-transform duration-300"
              style={{
                backgroundColor: 'var(--cta-bg)',
                transform: `translateX(${activeTabIndex * 100}%)`,
                transitionTimingFunction: 'var(--ease-spring)',
              }}
            />

            {TAB_ITEMS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className="relative z-10 h-8 rounded-full font-ui text-[13px] font-medium transition-colors duration-200 cursor-pointer"
                  style={{
                    color: selected ? 'var(--cta-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: CLASSICS (GUTENDEX API) */}
        {activeTab === 'classics' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-5 pb-3 space-y-3 shrink-0">
              {/* Softly Tinted Borderless Search Input */}
              <div
                className="relative flex items-center rounded-full h-10 px-3.5 gap-2.5"
                style={{ backgroundColor: 'var(--sheet-input-bg)' }}
              >
                <Search className="w-4 h-4 text-[var(--ink-muted)] shrink-0" strokeWidth={1.9} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search 70,000+ free books..."
                  aria-label="Search free classics"
                  className="w-full bg-transparent border-0 outline-none font-ui text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Quiet Horizontally Scrollable Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5">
                {GUTENDEX_CATEGORIES.map((item) => {
                  const selected = category === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id)}
                      className="h-8 px-3.5 rounded-full font-ui text-[12.5px] font-medium whitespace-nowrap transition-all shrink-0 cursor-pointer"
                      style={
                        selected
                          ? {
                              backgroundColor: 'var(--cta-bg)',
                              color: 'var(--cta-ink)',
                            }
                          : {
                              backgroundColor: 'var(--sheet-input-bg)',
                              color: 'var(--ink-secondary)',
                            }
                      }
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {classicsError && (
              <div className="mx-5 mb-2.5 px-3.5 py-2.5 rounded-[16px] flex items-center justify-between gap-2 text-[12.5px] font-ui text-[var(--ink-primary)]" style={{ backgroundColor: 'var(--sheet-input-bg)' }}>
                <span className="leading-snug">{classicsError}</span>
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="font-semibold text-[#D97745] shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Editorial Book Rows / Smooth Skeletons */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5 space-y-1">
              {isLoadingClassics ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="py-2.5 flex items-center justify-between gap-3.5 animate-pulse"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div
                        className="w-[44px] h-[62px] rounded-[10px] shrink-0"
                        style={{ backgroundColor: 'var(--sheet-input-bg)' }}
                      />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div
                          className="h-4 w-3/4 rounded-full"
                          style={{ backgroundColor: 'var(--sheet-input-bg)' }}
                        />
                        <div
                          className="h-3 w-1/2 rounded-full"
                          style={{ backgroundColor: 'var(--sheet-input-bg)' }}
                        />
                      </div>
                    </div>
                    <div
                      className="h-8 w-14 rounded-full shrink-0"
                      style={{ backgroundColor: 'var(--sheet-input-bg)' }}
                    />
                  </div>
                ))
              ) : results.length === 0 ? (
                <div className="py-14 text-center space-y-1.5">
                  <p className="font-editorial text-[19px] text-[var(--ink-primary)]">
                    No classics found
                  </p>
                  <p className="font-ui text-[13px] text-[var(--ink-secondary)]">
                    Try another author, title, or filter pill above.
                  </p>
                </div>
              ) : (
                results.map((book) => {
                  const isAdded = existingBookIds.has(book.bookId);
                  const isAddingThis = addingClassicId === book.id;
                  const isBusyOther = addingClassicId !== null && !isAddingThis;

                  return (
                    <div
                      key={book.id}
                      className="py-2.5 flex items-center justify-between gap-3.5"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <ClassicCoverThumb book={book} />
                        <div className="min-w-0 flex-1">
                          <p className="font-editorial text-[16px] font-medium leading-snug text-[var(--ink-primary)] line-clamp-1">
                            {book.title}
                          </p>
                          <p className="font-ui text-[12.5px] text-[var(--ink-secondary)] truncate mt-0.5">
                            {book.author}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isBusyOther || isAddingThis}
                        onClick={() => void handleClassicAdd(book)}
                        className="h-8 px-3.5 rounded-full font-ui text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 shrink-0 transition-all duration-200 active:scale-95 disabled:opacity-50 cursor-pointer min-w-[64px]"
                        style={
                          isAddingThis
                            ? {
                                backgroundColor: 'var(--sheet-input-bg)',
                                color: 'var(--ink-primary)',
                              }
                            : isAdded
                              ? {
                                  backgroundColor: 'var(--sheet-input-bg)',
                                  color: 'var(--ink-secondary)',
                                }
                              : {
                                  backgroundColor: 'var(--cta-bg)',
                                  color: 'var(--cta-ink)',
                                }
                        }
                      >
                        {isAddingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D97745]" />
                            <span>Adding</span>
                          </>
                        ) : isAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#D97745]" />
                            <span>Read</span>
                          </>
                        ) : (
                          <span>Add</span>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: UPLOAD (EPUB / TXT / MD ONLY) */}
        {activeTab === 'upload' && (
          <div className="flex-1 min-h-0 flex flex-col justify-center px-5 pb-6 pt-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".epub,.txt,.md,.markdown"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                void handleSelectedFile(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDropActive(true);
              }}
              onDragLeave={() => setIsDropActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDropActive(false);
                void handleSelectedFile(e.dataTransfer.files?.[0]);
              }}
              className="w-full min-h-[228px] rounded-[24px] border border-dashed px-6 py-10 flex flex-col items-center justify-center text-center gap-3.5 transition-all duration-200 active:scale-[0.99] cursor-pointer disabled:opacity-65"
              style={{
                borderColor: isDropActive ? '#D97745' : 'var(--sheet-dropzone-border)',
                backgroundColor: isDropActive ? 'var(--sheet-input-bg)' : 'transparent',
              }}
            >
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--sheet-input-bg)' }}
              >
                {isUploading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#D97745]" />
                ) : (
                  <BookUp className="w-5 h-5 text-[var(--ink-primary)]" strokeWidth={1.75} />
                )}
              </div>

              <div className="space-y-1.5">
                <p className="font-editorial text-[20px] leading-snug text-[var(--ink-primary)]">
                  {isUploading ? 'Preparing your cards…' : 'Tap to choose an EPUB, TXT, or MD file'}
                </p>
                <p className="font-ui text-[13px] text-[var(--ink-caption)]">
                  Up to 25 MB
                </p>
              </div>
            </button>

            <div className="mt-3 px-1 flex items-center justify-between gap-2 font-ui text-[13px] text-[var(--ink-caption)]">
              <span>
                {importedCount} of {freeLimit} personal uploads used
              </span>
              {importedCount >= freeLimit && !isRunningInTWA() && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPlus();
                  }}
                  className="inline-flex items-center gap-1 font-medium text-[#D97745] cursor-pointer shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Unlock Goodscroll+</span>
                </button>
              )}
            </div>

            {uploadError && (
              <p className="mt-3 text-center font-ui text-[13px] text-[#D97745] px-2">
                {uploadError}
              </p>
            )}
          </div>
        )}

        {/* TAB 3: PASTE (ARTICLES, ESSAYS & NOTES) */}
        {activeTab === 'paste' && (
          <div className="flex-1 min-h-0 flex flex-col px-5 pb-5 pt-1">
            <input
              type="text"
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Title (optional)"
              aria-label="Title (optional)"
              className="w-full bg-transparent border-0 outline-none font-editorial text-[22px] leading-snug tracking-[-0.015em] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] py-2"
            />

            <textarea
              value={pasteBody}
              onChange={(e) => {
                setPasteBody(e.target.value);
                if (pasteError) setPasteError(null);
              }}
              placeholder="Paste an essay, newsletter, or excerpt..."
              aria-label="Paste an essay, newsletter, or excerpt"
              className="w-full flex-1 min-h-[170px] bg-transparent border-0 outline-none resize-none font-editorial text-[16.5px] leading-[1.68] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] py-1"
            />

            {pasteError && (
              <p className="font-ui text-[12.5px] text-[#D97745] pb-2">{pasteError}</p>
            )}

            <div className="pt-3 space-y-3 shrink-0">
              <div className="flex items-center justify-between font-ui text-[13px] text-[var(--ink-caption)] tabular-nums">
                <span>
                  {pasteWordCount.toLocaleString()} {pasteWordCount === 1 ? 'word' : 'words'} · ~
                  {pasteMinutes} min read
                </span>
                {pasteBody.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPasteTitle('');
                      setPasteBody('');
                      setPasteError(null);
                    }}
                    className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={pasteWordCount === 0 || isCompilingPaste}
                onClick={() => void handleStartPastedReading()}
                className="w-full h-12 rounded-full font-ui text-[14.5px] font-medium inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] disabled:opacity-40 cursor-pointer"
                style={{
                  backgroundColor: 'var(--cta-bg)',
                  color: 'var(--cta-ink)',
                }}
              >
                {isCompilingPaste ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Preparing Cards…</span>
                  </>
                ) : (
                  <span>Start Reading</span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
