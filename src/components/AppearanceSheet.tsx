import { Minus, Plus, Sparkles, X } from 'lucide-react';
import type { ReaderSettings, ReadingTheme } from '@/types/folio';

interface AppearanceSheetProps {
  open: boolean;
  settings: ReaderSettings;
  onUpdate: (patch: Partial<ReaderSettings>) => void;
  onClose: () => void;
}

const THEMES: Array<{
  id: ReadingTheme;
  label: string;
  bg: string;
  ink: string;
  border: string;
}> = [
  { id: 'paper', label: 'Paper', bg: '#FAF8F4', ink: '#1B1A18', border: '#E4DEC9' },
  { id: 'light', label: 'Light', bg: '#FFFFFF', ink: '#111111', border: '#E5E5EA' },
  { id: 'sepia', label: 'Sepia', bg: '#F3EBD8', ink: '#2B2217', border: '#DDD0B5' },
  { id: 'oled', label: 'Black', bg: '#000000', ink: '#F2F0EC', border: '#3A3A3C' },
];

export function AppearanceSheet({
  open,
  settings,
  onUpdate,
  onClose,
}: AppearanceSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/25 backdrop-blur-[2px]"
      style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Reading Appearance"
    >
      <div
        className="liquid-glass-strong animate-folio-sheet w-full max-w-[400px] rounded-[28px] p-5 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-ui text-[16px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
            Themes & Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance settings"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Font Size Stepper */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdate({ fontSize: Math.max(1, settings.fontSize - 1) })}
            disabled={settings.fontSize <= 1}
            aria-label="Decrease font size"
            className="flex-1 h-11 rounded-[14px] flex items-center justify-center gap-1 font-editorial text-[14px] text-[var(--ink-primary)] disabled:opacity-35 transition-all active:scale-97 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <Minus className="w-3.5 h-3.5" />
            <span>A</span>
          </button>

          <div className="px-2 flex items-center gap-1" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((step) => (
              <span
                key={step}
                className="w-1.5 h-1.5 rounded-full transition-opacity"
                style={{
                  backgroundColor: 'var(--ink-primary)',
                  opacity: step <= settings.fontSize ? 0.85 : 0.18,
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => onUpdate({ fontSize: Math.min(5, settings.fontSize + 1) })}
            disabled={settings.fontSize >= 5}
            aria-label="Increase font size"
            className="flex-1 h-11 rounded-[14px] flex items-center justify-center gap-1 font-editorial text-[18px] text-[var(--ink-primary)] disabled:opacity-35 transition-all active:scale-97 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <span>A</span>
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 4 Apple Reading Themes */}
        <div className="grid grid-cols-4 gap-2.5">
          {THEMES.map((theme) => {
            const active = settings.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onUpdate({ theme: theme.id })}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <div
                  className="w-full aspect-[4/3] rounded-[14px] flex items-center justify-center font-editorial text-[18px] transition-all duration-150 group-active:scale-95"
                  style={{
                    backgroundColor: theme.bg,
                    color: theme.ink,
                    border: active
                      ? '2px solid var(--ink-primary)'
                      : `1px solid ${theme.border}`,
                  }}
                >
                  Aa
                </div>
                <span
                  className={`font-ui text-[11.5px] ${
                    active
                      ? 'font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {theme.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Typography Switcher */}
        <div
          className="p-1 rounded-[14px] grid grid-cols-2 gap-1"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          <button
            type="button"
            onClick={() => onUpdate({ fontFamily: 'serif' })}
            className="h-9 rounded-[11px] font-editorial text-[14px] transition-all cursor-pointer"
            style={
              settings.fontFamily === 'serif'
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-primary)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                  }
                : { color: 'var(--ink-secondary)' }
            }
          >
            New York Serif
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ fontFamily: 'sans' })}
            className="h-9 rounded-[11px] font-ui text-[13.5px] transition-all cursor-pointer"
            style={
              settings.fontFamily === 'sans'
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--ink-primary)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                  }
                : { color: 'var(--ink-secondary)' }
            }
          >
            SF Pro Sans
          </button>
        </div>

        {/* Ambient Cover Glow Toggle */}
        <button
          type="button"
          onClick={() => onUpdate({ ambientGlow: !settings.ambientGlow })}
          className="w-full px-3.5 py-3 rounded-[15px] flex items-center justify-between cursor-pointer transition-colors"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          <span className="flex items-center gap-2.5 font-ui text-[13.5px] font-medium text-[var(--ink-primary)]">
            <Sparkles className="w-4 h-4 text-[var(--ink-secondary)]" />
            <span>Ambient Cover Glow</span>
          </span>
          <span
            className="w-11 h-6 rounded-full p-0.5 flex items-center transition-colors duration-200"
            style={{
              backgroundColor: settings.ambientGlow ? 'var(--cta-bg)' : 'var(--hairline)',
              justifyContent: settings.ambientGlow ? 'flex-end' : 'flex-start',
            }}
          >
            <span
              className="w-5 h-5 rounded-full shadow-sm"
              style={{
                backgroundColor: settings.ambientGlow ? 'var(--cta-ink)' : 'var(--bg-surface)',
              }}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
