import { ChevronLeft } from 'lucide-react';

interface LegalPageProps {
  kind: 'privacy' | 'terms';
  onBack: () => void;
  onSwitchKind: (kind: 'privacy' | 'terms') => void;
}

export function LegalPage({ kind, onBack, onSwitchKind }: LegalPageProps) {
  const isPrivacy = kind === 'privacy';

  return (
    <div className="min-h-dvh w-full bg-[#000000] text-[#F2F0EC] pb-24">
      <header className="sticky top-0 z-30 bg-black/85 backdrop-blur-md border-b border-white/10 px-5 py-3.5">
        <div className="max-w-[680px] mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="h-9 pl-2 pr-3.5 rounded-full bg-white/10 hover:bg-white/15 font-ui text-[13px] font-medium text-[#F2F0EC] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Goodscroll</span>
          </button>

          <span className="font-editorial text-[18px] text-[#F2F0EC]">Goodscroll</span>
        </div>
      </header>

      <main className="max-w-[680px] mx-auto px-6 pt-12 space-y-8">
        <div className="space-y-2">
          <p className="font-ui text-[11px] font-semibold tracking-[0.18em] uppercase text-[#D97745]">
            goodscroll.app
          </p>
          <h1 className="font-editorial text-[36px] leading-tight tracking-[-0.02em] font-medium">
            {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
          </h1>
          <p className="font-ui text-[13px] text-[#8E8E93]">
            Effective November 2026
          </p>
        </div>

        {isPrivacy ? (
          <div className="space-y-6 font-ui text-[14.5px] leading-[1.7] text-[#C7C5C0]">
            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">1. Local-First by Design</h2>
              <p>
                Goodscroll processes imported EPUB, MOBI, TXT, and Markdown files directly on your device inside your browser&apos;s IndexedDB storage. You can read, highlight passages, and track your daily ritual offline without creating an account.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">2. Optional Google Sign-In & Cloud Sync</h2>
              <p>
                If you choose to sign in with Google, we store your reading progress, saved highlights, display settings, and 90-day reading ritual counts privately under your authenticated Firebase user ID (`uid`). Strict Firestore and Cloud Storage security rules prevent any other user from accessing your personal library or highlights.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">3. Analytics & Zero Ad Tracking</h2>
              <p>
                Goodscroll displays zero third-party ads and never sells personal data. We collect minimal, aggregated product analytics (such as book import counts, highlight shares, and daily ritual completions) via Firebase Analytics strictly to improve reading reliability.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">4. Your Control & Deletion</h2>
              <p>
                You can remove imported books anytime inside your Library, clear browser storage to erase local data, or sign out and request full account deletion by contacting support at{' '}
                <span className="text-[#F2F0EC]">hello@goodscroll.app</span>.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 font-ui text-[14.5px] leading-[1.7] text-[#C7C5C0]">
            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">1. Personal Reading Use</h2>
              <p>
                Goodscroll is a personal ebook reading and habit application. You are responsible for ensuring that any EPUB, MOBI, TXT, or Markdown files you import into your private Library are DRM-free works you own or have the legal right to read.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">2. Starter Classics & Content Rights</h2>
              <p>
                Optional starter editions included for new readers are sourced exclusively from public-domain literature. Goodscroll does not host or distribute copyrighted commercial ebooks publicly.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">3. Goodscroll+ Subscriptions</h2>
              <p>
                Goodscroll+ subscriptions renew automatically on your chosen monthly or annual billing cycle unless canceled prior to renewal. You may cancel anytime with no penalty, and your local books and reading history remain yours.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-editorial text-[21px] text-[#F2F0EC]">4. Availability</h2>
              <p>
                Goodscroll is provided &ldquo;as is&rdquo; with continuous improvements to parsing, sync, and reading comfort. Questions can be sent to{' '}
                <span className="text-[#F2F0EC]">hello@goodscroll.app</span>.
              </p>
            </section>
          </div>
        )}

        <footer className="pt-8 border-t border-white/10 flex items-center justify-between text-[12.5px] font-ui text-[#8E8E93]">
          <span>© 2026 Goodscroll</span>
          <button
            type="button"
            onClick={() => onSwitchKind(isPrivacy ? 'terms' : 'privacy')}
            className="text-[#F2F0EC] hover:opacity-80 transition-opacity cursor-pointer"
          >
            {isPrivacy ? 'Read Terms of Service →' : 'Read Privacy Policy →'}
          </button>
        </footer>
      </main>
    </div>
  );
}
