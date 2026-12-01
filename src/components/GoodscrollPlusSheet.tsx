import { useEffect, useState } from 'react';
import { Cloud, FileUp, Heart, Sparkles, X } from 'lucide-react';
import {
  isRunningInTWA,
  trackCheckoutClicked,
  trackPaywallViewed,
  type PaywallTrigger,
} from '@/lib/analytics';

interface GoodscrollPlusSheetProps {
  open: boolean;
  trigger: PaywallTrigger;
  importedCount: number;
  freeLimit: number;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onClose: () => void;
}

export function GoodscrollPlusSheet({
  open,
  trigger,
  importedCount,
  freeLimit,
  onOpenPrivacy,
  onOpenTerms,
  onClose,
}: GoodscrollPlusSheetProps) {
  const [checkoutNoticeVisible, setCheckoutNoticeVisible] = useState(false);
  const inTWA = isRunningInTWA();

  useEffect(() => {
    if (!open || inTWA) {
      setCheckoutNoticeVisible(false);
      return;
    }
    trackPaywallViewed({ trigger });
  }, [open, trigger, inTWA]);

  if (!open || inTWA) return null;

  const handleCheckout = () => {
    trackCheckoutClicked({
      plan: 'lifetime',
      price_usd: 12,
      checkout_enabled: false,
    });
    setCheckoutNoticeVisible(true);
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
            Pay once, own it forever. No subscriptions.
          </p>
        </div>

        {/* Single Lifetime Offer Card */}
        <div
          className="relative rounded-[22px] p-4 flex flex-col gap-2.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '2px solid #D97745',
            boxShadow: '0 10px 28px rgba(217, 119, 69, 0.16)',
          }}
        >
          <span className="inline-block self-start px-2.5 py-0.5 rounded-full font-ui text-[10px] font-semibold tracking-[0.12em] uppercase bg-[#D97745] text-white">
            ONE-TIME · LIFETIME ACCESS
          </span>

          <div className="flex items-baseline gap-2 pt-0.5">
            <p className="font-editorial text-[34px] leading-none font-medium text-[var(--ink-primary)]">
              $12
            </p>
          </div>

          <p className="font-ui text-[12px] leading-snug text-[var(--ink-secondary)]">
            Pay once · Yours forever · All future updates included
          </p>
        </div>

        {/* Benefits */}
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
              icon: Heart,
              title: 'Support indie development',
              sub: 'Unlock all upcoming themes and features with zero recurring fees',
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

        {/* Fake-Door Lifetime Checkout CTA */}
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
            Unlock Goodscroll+ · $12 once
          </button>

          {checkoutNoticeVisible && (
            <p
              className="rounded-[14px] px-3.5 py-2.5 font-ui text-[12px] leading-snug text-center text-[var(--ink-primary)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid rgba(217, 119, 69, 0.35)',
              }}
              role="status"
            >
              Early access checkout opens soon — your starter books, share cards, and ritual stats remain free.
            </p>
          )}

          <div className="flex items-center justify-center gap-3 font-ui text-[11px] text-[var(--ink-muted)] pt-0.5">
            <span>One-time payment</span>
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
