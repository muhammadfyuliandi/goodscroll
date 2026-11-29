import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileUp,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { ReaderSettings, ReadingTheme } from '@/types/folio';

interface AboutLandingPageProps {
  settings: ReaderSettings;
  onUpdateTheme: (theme: ReadingTheme) => void;
  onStartReading: () => void;
  onOpenLibrary: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

const DEMO_BEATS = [
  {
    id: 'opener',
    label: 'Chapter Opener',
    kicker: 'PART 1',
    title: 'The First Ten Cards',
    body: 'Most noise is not loud. It is merely unfinished thought wearing the disguise of urgency.',
    style: 'opener' as const,
  },
  {
    id: 'dialogue',
    label: 'Dialogue Beat',
    kicker: 'CHAPTER I · DIALOGUE',
    title: '',
    body: '“Are you awake, Tomas?”\n“Define awake. If this is about the greenhouse valve again, it holds until breakfast.”',
    style: 'dialogue' as const,
  },
  {
    id: 'pullquote',
    label: 'Pull-Quote Exhale',
    kicker: 'GOODSCROLL',
    title: '',
    body: 'Ten calm cards a day quietly finishes twelve books a year.',
    style: 'pullquote' as const,
  },
];

const THEME_SWATCHES: Array<{ id: ReadingTheme; name: string; bg: string; ink: string }> = [
  { id: 'oled', name: 'True Black', bg: '#000000', ink: '#F2F0EC' },
  { id: 'paper', name: 'Warm Paper', bg: '#FAF8F4', ink: '#1B1A18' },
  { id: 'sepia', name: 'Soft Sepia', bg: '#F3EBD8', ink: '#2B2217' },
  { id: 'light', name: 'Pure Light', bg: '#FFFFFF', ink: '#111111' },
];

export function AboutLandingPage({
  settings,
  onUpdateTheme,
  onStartReading,
  onOpenLibrary,
  onOpenPrivacy,
  onOpenTerms,
}: AboutLandingPageProps) {
  const [beatIdx, setBeatIdx] = useState(0);
  const activeBeat = DEMO_BEATS[beatIdx];

  return (
    <div className="min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--ink-primary)] pb-24">
      <header className="sticky top-0 z-30 px-5 sm:px-8 pt-4">
        <div className="max-w-[920px] mx-auto liquid-glass rounded-full px-5 h-13 flex items-center justify-between">
          <button
            type="button"
            onClick={onStartReading}
            className="font-editorial text-[21px] tracking-[-0.02em] font-medium text-[var(--ink-primary)] cursor-pointer"
          >
            Goodscroll
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenLibrary}
              className="hidden sm:inline-block font-ui text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              Import Books
            </button>
            <button
              type="button"
              onClick={onStartReading}
              className="h-8 px-4 rounded-full font-ui text-[13px] font-medium flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
            >
              <span>Start Reading</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[920px] mx-auto px-6 sm:px-8 pt-16 sm:pt-24 space-y-24">
        {/* Hero */}
        <section className="text-center max-w-[660px] mx-auto space-y-7">
          <p className="font-ui text-[12px] font-semibold tracking-[0.2em] uppercase text-[#D97745]">
            Reclaim Your Scroll
          </p>
          <h1 className="font-editorial text-[46px] sm:text-[68px] leading-[1.04] tracking-[-0.03em] font-medium text-[var(--ink-primary)]">
            Scroll your own books instead of feeds.
          </h1>
          <p className="font-ui text-[17px] sm:text-[19px] leading-[1.55] text-[var(--ink-secondary)] max-w-[520px] mx-auto">
            Goodscroll turns your EPUB, MOBI, and text library into calm, one-screen editorial cards—paired with a quiet 10-card daily ritual.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStartReading}
              className="h-12 px-7 rounded-full font-ui text-[15px] font-medium flex items-center gap-2 transition-transform active:scale-96 cursor-pointer shadow-md"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
            >
              <span>Open Goodscroll</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenLibrary}
              className="h-12 px-6 rounded-full font-ui text-[15px] font-medium text-[var(--ink-primary)] transition-transform active:scale-96 cursor-pointer"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              Import an EPUB
            </button>
          </div>
        </section>

        {/* Interactive Smart Card Pacing Showcase */}
        <section className="space-y-6">
          <div className="text-center space-y-2">
            <h2 className="font-editorial text-[32px] sm:text-[40px] tracking-[-0.025em] font-medium">
              Smart Card Pacing.
            </h2>
            <p className="font-ui text-[15px] text-[var(--ink-secondary)] max-w-[460px] mx-auto">
              Every chapter is automatically broken into distinct visual beats—openers, crisp dialogue, and quiet pull-quotes.
            </p>
          </div>

          <div className="flex justify-center">
            <div
              className="inline-flex p-1 rounded-full"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              {DEMO_BEATS.map((beat, idx) => (
                <button
                  key={beat.id}
                  type="button"
                  onClick={() => setBeatIdx(idx)}
                  className="h-8 px-4 rounded-full font-ui text-[12.5px] font-medium transition-all cursor-pointer"
                  style={
                    beatIdx === idx
                      ? {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--ink-primary)',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                        }
                      : { color: 'var(--ink-secondary)' }
                  }
                >
                  {beat.label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="max-w-[540px] mx-auto min-h-[300px] rounded-[32px] p-8 sm:p-11 flex flex-col justify-center liquid-glass transition-all duration-300"
            style={{
              backgroundImage:
                'radial-gradient(ellipse 80% 45% at 50% 10%, hsla(22, 62%, 52%, var(--glow-opacity)), transparent 70%)',
            }}
          >
            {activeBeat.style === 'opener' && (
              <div className="space-y-4">
                <p className="font-ui text-[11px] font-semibold tracking-[0.2em] uppercase text-[#D97745]">
                  {activeBeat.kicker}
                </p>
                <h3 className="font-editorial text-[28px] leading-[1.15] font-medium">
                  {activeBeat.title}
                </h3>
                <div className="w-8 h-[1.5px] bg-[#D97745]/70 rounded-full" />
                <p className="font-editorial text-[20px] leading-[1.58] folio-dropcap">
                  {activeBeat.body}
                </p>
              </div>
            )}

            {activeBeat.style === 'dialogue' && (
              <div
                className="space-y-4 pl-4 border-l-[1.5px]"
                style={{ borderColor: 'var(--hairline)' }}
              >
                {activeBeat.body.split('\n').map((line, i) => (
                  <p key={i} className="font-editorial text-[20px] leading-[1.58]">
                    {line}
                  </p>
                ))}
              </div>
            )}

            {activeBeat.style === 'pullquote' && (
              <div className="text-center space-y-4 py-4">
                <div className="w-7 h-[1.5px] mx-auto bg-[#D97745]/70 rounded-full" />
                <blockquote className="font-editorial italic text-[28px] sm:text-[32px] leading-[1.28]">
                  {activeBeat.body}
                </blockquote>
                <p className="font-ui text-[11px] tracking-[0.16em] uppercase text-[var(--ink-muted)]">
                  {activeBeat.kicker}
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Three Craft Pillars */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            {
              icon: FileUp,
              title: 'Your Own Library',
              desc: 'Import DRM-free EPUB, MOBI, Markdown, or TXT files. Compiled locally in milliseconds—offline ready.',
            },
            {
              icon: BookOpen,
              title: 'Quiet Daily Ritual',
              desc: '10 cards a day, a 90-day OLED heatmap, and a forgiving 1-day grace period—zero cartoon noise.',
            },
            {
              icon: Share2,
              title: 'Share Worthy Lines',
              desc: 'Export Retina Story cards for favorite highlights, reading progress, and weekly doomscroll reclaimed.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[26px] p-6 space-y-3"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              <item.icon className="w-5 h-5 text-[var(--ink-primary)]" strokeWidth={1.75} />
              <h3 className="font-editorial text-[21px] font-medium">{item.title}</h3>
              <p className="font-ui text-[14px] leading-[1.55] text-[var(--ink-secondary)]">
                {item.desc}
              </p>
            </div>
          ))}
        </section>

        {/* Interactive Surface Swatch Preview */}
        <section className="text-center space-y-6">
          <div className="inline-flex items-center gap-1.5 font-ui text-[12px] font-medium text-[var(--ink-muted)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tap a surface to preview live</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-[640px] mx-auto">
            {THEME_SWATCHES.map((swatch) => {
              const active = settings.theme === swatch.id;
              return (
                <button
                  key={swatch.id}
                  type="button"
                  onClick={() => onUpdateTheme(swatch.id)}
                  className="p-4 rounded-[20px] flex flex-col items-center gap-2 transition-transform active:scale-96 cursor-pointer"
                  style={{
                    backgroundColor: swatch.bg,
                    color: swatch.ink,
                    border: active
                      ? '2px solid var(--ink-primary)'
                      : '1px solid var(--hairline)',
                  }}
                >
                  <span className="font-editorial text-[24px]">Aa</span>
                  <span className="font-ui text-[12px] font-medium opacity-80">{swatch.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Closing CTA & Legal Footer */}
        <section className="text-center pt-6 space-y-5">
          <h2 className="font-editorial text-[34px] sm:text-[42px] tracking-[-0.025em] font-medium">
            Read ten cards tonight.
          </h2>
          <button
            type="button"
            onClick={onStartReading}
            className="h-12 px-8 rounded-full font-ui text-[15px] font-medium inline-flex items-center gap-2 transition-transform active:scale-96 cursor-pointer shadow-md"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            <span>Open Goodscroll</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <footer className="pt-12 flex flex-wrap items-center justify-center gap-5 font-ui text-[12px] text-[var(--ink-muted)]">
            <span>goodscroll.app</span>
            <button type="button" onClick={onOpenPrivacy} className="hover:text-[var(--ink-primary)] cursor-pointer">
              Privacy
            </button>
            <button type="button" onClick={onOpenTerms} className="hover:text-[var(--ink-primary)] cursor-pointer">
              Terms
            </button>
          </footer>
        </section>
      </main>
    </div>
  );
}
