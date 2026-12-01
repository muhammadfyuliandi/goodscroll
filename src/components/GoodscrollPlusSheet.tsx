import { useState } from 'react';
import { Check, Cloud, FileUp, Share2, Sparkles, X } from 'lucide-react';
import { trackGoodscrollEvent } from '@/services/analytics';

interface GoodscrollPlusSheetProps {
  open: boolean;
  importedCount: number;
  freeLimit: number;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onClose: () => void;
}

const CHECKOUT_ANNUAL = import.meta.env.VITE_GOODSCROLL_PLUS_ANNUAL_URL as string | undefined;
const CHECKOUT_MONTHLY = import.meta.env.VITE_GOODSCROLL_PLUS_MONTHLY_URL as string | undefined;

export function GoodscrollPlusSheet({
  open,
  importedCount,
  freeLimit,
  onOpenPrivacy,
  onOpenTerms,
  onClose,
}: GoodscrollPlusSheetProps) {
  const [plan, setPlan] = useState<'annual' | 'monthly'>('annual');
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  if (!open) return null;

  const handleCheckout = () => {
    trackGoodscrollEvent('checkout_clicked', {
      plan,
      price: plan === 'annual' ? 39.99 : 4.99,
    });

    const url = plan === 'annual' ? CHECKOUT_ANNUAL : CHECKOUT_MONTHLY;
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    setCheckoutNotice('Checkout opens soon — your starter books and ritual stats remain free.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-[5px]"
      style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Goodscroll Plus"
    >
      <div
        className="liquid-glass-strong animate-folio-sheet w-full max-w-[430px] max-h-[92dvh] overflow-y-auto rounded-[30px] p-6 space-y-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Goodscroll Plus"
          className="absolute top-5 right-5 w-8 h-8 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="space-y-2 pr-8">
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-ui text-[11px] font-semibold tracking-[0.12em] uppercase"
            style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--ink-primary)' }}
          >
            <Sparkles className="w-3 h-3 text-[#D97745]" />
            <span>Goodscroll+</span>
          </div>
          <h2 className="font-editorial text-[30px] leading-[1.12] tracking-[-0.02em] font-medium text-[var(--ink-primary)]">
            Your entire library, in calm daily flow.
          </h2>
          <p className="font-ui text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
            Unlock unlimited personal uploads, seamless cloud sync, and editorial sharing cards.
          </p>
        </div>

        {/* Apple StoreKit Dual Selectable Plan Cards */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          {/* Annual Plan Card (Featured) */}
          <button
            type="button"
            onClick={() => {
              setPlan('annual');
              setCheckoutNotice(null);
            }}
            aria-pressed={plan === 'annual'}
            className="relative rounded-[20px] p-3.5 text-left flex flex-col justify-between gap-3 transition-all duration-200 cursor-pointer"
            style={{
              backgroundColor: plan === 'annual' ? 'var(--bg-surface)' : 'var(--bg-elevated)',
              border:
                plan === 'annual'
                  ? '2px solid #D97745'
                  : '1.5px solid var(--hairline)',
              boxShadow:
                plan === 'annual'
                  ? '0 10px 28px rgba(217, 119, 69, 0.16)'
                  : undefined,
            }}
          >
            <span className="inline-block self-start px-2 py-0.5 rounded-full font-ui text-[9.5px] font-semibold tracking-[0.1em] uppercase bg-[#D97745] text-white">
              Save 33%
            </span>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="font-ui text-[13px] font-semibold text-[var(--ink-primary)]">
                  Annual
                </span>
                <span
                  className="w-4 h-4 rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: plan === 'annual' ? '#D97745' : 'transparent',
                    border: plan === 'annual' ? 'none' : '1.5px solid var(--ink-muted)',
                  }}
                >
                  {plan === 'annual' && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
                </span>
              </div>
              <p className="font-editorial text-[24px] leading-tight font-medium text-[var(--ink-primary)]">
                $3.33
                <span className="font-ui text-[11.5px] font-normal text-[var(--ink-secondary)]">
                  /mo
                </span>
              </p>
              <p className="font-ui text-[11px] leading-snug text-[var(--ink-secondary)]">
                $39.99/yr · 7-day free trial
              </p>
            </div>
          </button>

          {/* Monthly Plan Card */}
          <button
            type="button"
            onClick={() => {
              setPlan('monthly');
              setCheckoutNotice(null);
            }}
            aria-pressed={plan === 'monthly'}
            className="relative rounded-[20px] p-3.5 text-left flex flex-col justify-between gap-3 transition-all duration-200 cursor-pointer"
            style={{
              backgroundColor: plan === 'monthly' ? 'var(--bg-surface)' : 'var(--bg-elevated)',
              border:
                plan === 'monthly'
                  ? '2px solid var(--ink-primary)'
                  : '1.5px solid var(--hairline)',
            }}
          >
            <span className="inline-block self-start px-2 py-0.5 rounded-full font-ui text-[9.5px] font-medium tracking-[0.08em] uppercase text-[var(--ink-muted)]" style={{ backgroundColor: 'var(--bg-canvas)' }}>
              Flexible
            </span>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="font-ui text-[13px] font-semibold text-[var(--ink-primary)]">
                  Monthly
                </span>
                <span
                  className="w-4 h-4 rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: plan === 'monthly' ? 'var(--ink-primary)' : 'transparent',
                    border: plan === 'monthly' ? 'none' : '1.5px solid var(--ink-muted)',
                  }}
                >
                  {plan === 'monthly' && (
                    <Check className="w-2.5 h-2.5 text-[var(--bg-canvas)]" strokeWidth={3} />
                  )}
                </span>
              </div>
              <p className="font-editorial text-[24px] leading-tight font-medium text-[var(--ink-primary)]">
                $4.99
                <span className="font-ui text-[11.5px] font-normal text-[var(--ink-secondary)]">
                  /mo
                </span>
              </p>
              <p className="font-ui text-[11px] leading-snug text-[var(--ink-secondary)]">
                Billed monthly · Cancel anytime
              </p>
            </div>
          </button>
        </div>

        {/* Pro Benefits */}
        <ul className="space-y-2.5 pt-0.5">
          {[
            {
              icon: FileUp,
              title: 'Unlimited EPUB, MOBI & TXT books',
              sub: `Free tier includes ${freeLimit} personal uploads (${importedCount}/${freeLimit} used)`,
            },
            {
              icon: Cloud,
              title: 'Cross-device cloud sync',
              sub: 'Keep your reading position, highlights, and 90-day streak everywhere',
            },
            {
              icon: Share2,
              title: 'Editorial Share Studio',
              sub: 'Retina Story cards for quotes, reading progress, and weekly rituals',
            },
          ].map((perk) => (
            <li key={perk.title} className="flex items-start gap-3">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--ink-primary)' }}
              >
                <perk.icon className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <p className="font-ui text-[13.5px] font-medium text-[var(--ink-primary)] leading-snug">
                  {perk.title}
                </p>
                <p className="font-ui text-[12px] text-[var(--ink-secondary)] leading-snug mt-0.5">
                  {perk.sub}
                </p>
              </div>
            </li>
          ))}
        </ul>

        {/* Clean Production Checkout CTA */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleCheckout}
            className="w-full h-12 rounded-full font-ui text-[14.5px] font-semibold transition-transform active:scale-97 cursor-pointer shadow-sm"
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            {plan === 'annual'
              ? 'Continue to Checkout · $39.99/yr'
              : 'Continue to Checkout · $4.99/mo'}
          </button>

          {checkoutNotice && (
            <p className="font-ui text-[12px] text-center text-[var(--ink-secondary)]">
              {checkoutNotice}
            </p>
          )}

          <div className="flex items-center justify-center gap-3 font-ui text-[11px] text-[var(--ink-muted)] pt-0.5">
            <span>Cancel anytime</span>
            <span>·</span>
            <button
              type="button"
              onClick={onOpenTerms}
              className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              Terms
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
            >
              Privacy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
