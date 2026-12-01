import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import type { CompiledBook, RitualState, StoryCard } from '@/types/folio';
import { trackGoodscrollEvent } from '@/services/analytics';
import { computeWeeklyReclaimed } from '@/data/ritualEngine';
import {
  canvasToPngFile,
  renderShareCardCanvas,
  type ShareAspect,
  type ShareCardMode,
  type ShareStyleTheme,
} from '@/utils/shareCardRenderer';

interface ShareStudioSheetProps {
  open: boolean;
  book?: CompiledBook;
  card?: StoryCard;
  ritual: RitualState;
  initialMode?: ShareCardMode;
  progressPercent?: number;
  onClose: () => void;
}

const STUDIO_THEMES: Array<{ id: ShareStyleTheme; label: string; swatch: string; ring: string }> = [
  { id: 'obsidian', label: 'Obsidian', swatch: '#0B0B0D', ring: '#3A3A3D' },
  { id: 'paper', label: 'Paper', swatch: '#FAF8F4', ring: '#DCD6C8' },
  { id: 'sepia', label: 'Sepia', swatch: '#F3EBD8', ring: '#D7C9AE' },
  { id: 'cover', label: 'Edition', swatch: '#2D2234', ring: '#7D4E57' },
];

export function ShareStudioSheet({
  open,
  book,
  card,
  ritual,
  initialMode = 'quote',
  progressPercent = 0,
  onClose,
}: ShareStudioSheetProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<ShareCardMode>(initialMode);
  const [aspect, setAspect] = useState<ShareAspect>('story');
  const [styleTheme, setStyleTheme] = useState<ShareStyleTheme>('obsidian');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setSavedNotice(null);
      setCopied(false);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    renderShareCardCanvas(canvasRef.current, {
      book,
      card,
      ritual,
      mode,
      aspect,
      styleTheme,
      progressPercent,
    });
  }, [open, book, card, ritual, mode, aspect, styleTheme, progressPercent]);

  if (!open) return null;

  const safeSlug = (book?.id ?? 'ritual').slice(0, 32);
  const filename = `goodscroll-${safeSlug}-${mode}-${aspect}.png`;

  const triggerDownload = (url: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const buildShareText = () => {
    if (mode === 'ritual') {
      const weekly = computeWeeklyReclaimed(ritual.dailyCounts, ritual.dailyMinutes);
      return `${weekly.minutesThisWeek} mins of Goodscroll this week · ${weekly.cardsThisWeek} cards read (${ritual.currentStreak}-day streak)\ngoodscroll.app`;
    }
    if (mode === 'quote' && book && card) {
      return `“${card.paragraphs.join(' ')}”\n— ${book.title}, ${book.author}\ngoodscroll.app`;
    }
    if (mode === 'finished' && book) {
      return `Finished reading ${book.title} by ${book.author} on Goodscroll.\ngoodscroll.app`;
    }
    if (book) {
      return `Currently reading ${book.title} by ${book.author} (${progressPercent}%) on Goodscroll.\ngoodscroll.app`;
    }
    return 'goodscroll.app';
  };

  const handleNativeShare = async () => {
    if (!canvasRef.current) return;
    const file = await canvasToPngFile(canvasRef.current, filename);
    if (!file) return;

    trackGoodscrollEvent('highlight_shared', { mode, aspect, style: styleTheme });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: book ? `${book.title} — Goodscroll` : 'Goodscroll Weekly Ritual',
          text: buildShareText(),
        });
        setSavedNotice('Shared!');
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    const dataUrl = canvasRef.current.toDataURL('image/png');
    triggerDownload(dataUrl);
    setSavedNotice('Saved 2× Retina PNG — ready for Instagram Stories');
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    trackGoodscrollEvent('highlight_shared', { mode, aspect, style: styleTheme });
    triggerDownload(canvasRef.current.toDataURL('image/png'));
    setSavedNotice('Downloaded PNG');
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      trackGoodscrollEvent('highlight_shared', { mode, aspect, style: 'text' });
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setSavedNotice('Copy unavailable in this browser');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-[5px]"
      style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share Studio"
    >
      <div
        className="liquid-glass-strong animate-folio-sheet w-full max-w-[430px] max-h-[92dvh] rounded-[30px] p-5 flex flex-col gap-4 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-ui text-[16px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
              Share Card
            </h2>
            <p className="font-ui text-[12px] text-[var(--ink-secondary)]">
              goodscroll.app · Stories & Posts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share studio"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          className="p-1 rounded-[14px] grid grid-cols-4 gap-1"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          {(
            [
              { id: 'quote', label: 'Quote' },
              { id: 'reading', label: 'Reading' },
              { id: 'finished', label: 'Finished' },
              { id: 'ritual', label: 'Ritual' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className="h-8 rounded-[10px] font-ui text-[12px] font-medium transition-all cursor-pointer"
              style={
                mode === tab.id
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--ink-primary)',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                    }
                  : { color: 'var(--ink-secondary)' }
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Live Retina Canvas Preview */}
        <div className="flex items-center justify-center py-1">
          <div
            className="relative rounded-[20px] overflow-hidden shadow-[0_18px_46px_rgba(0,0,0,0.32)] transition-all duration-300"
            style={{
              width: aspect === 'story' ? '186px' : '220px',
              aspectRatio: aspect === 'story' ? '9 / 16' : '4 / 5',
            }}
          >
            <canvas
              ref={canvasRef}
              className="w-full h-full block"
              aria-label="Share card preview"
            />
          </div>
        </div>

        {/* Aspect + Theme Controls */}
        <div className="flex items-center justify-between gap-3">
          {mode !== 'ritual' ? (
            <div className="flex items-center gap-2">
              {STUDIO_THEMES.map((item) => {
                const active = styleTheme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStyleTheme(item.id)}
                    title={item.label}
                    aria-label={`${item.label} share style`}
                    className="w-8 h-8 rounded-full transition-transform active:scale-92 cursor-pointer"
                    style={{
                      background:
                        item.id === 'cover' && book ? book.palette.coverBg : item.swatch,
                      border: active
                        ? '2.5px solid var(--ink-primary)'
                        : `1px solid ${item.ring}`,
                      transform: active ? 'scale(1.08)' : undefined,
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <span className="font-ui text-[12px] text-[var(--ink-secondary)]">
              OLED Amber Edition
            </span>
          )}

          <div
            className="p-0.5 rounded-full inline-flex items-center"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <button
              type="button"
              onClick={() => setAspect('story')}
              className="h-7 px-3 rounded-full font-ui text-[11.5px] font-medium cursor-pointer"
              style={
                aspect === 'story'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)' }
                  : { color: 'var(--ink-secondary)' }
              }
            >
              9:16 Story
            </button>
            <button
              type="button"
              onClick={() => setAspect('post')}
              className="h-7 px-3 rounded-full font-ui text-[11.5px] font-medium cursor-pointer"
              style={
                aspect === 'post'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)' }
                  : { color: 'var(--ink-secondary)' }
              }
            >
              4:5 Post
            </button>
          </div>
        </div>

        {savedNotice && (
          <p className="font-ui text-[12px] text-center text-[var(--ink-secondary)]">
            {savedNotice}
          </p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="flex-1 h-11 rounded-full font-ui text-[14px] font-medium flex items-center justify-center gap-2 transition-transform active:scale-97 cursor-pointer shadow-sm"
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            <Share2 className="w-4 h-4" />
            <span>Share to Stories</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download PNG"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--ink-primary)] transition-transform active:scale-94 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleCopyText()}
            aria-label="Copy formatted quote"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--ink-primary)] transition-transform active:scale-94 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
