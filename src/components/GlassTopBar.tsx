import type { AppViewMode } from '@/types/folio';

type PrimaryTab = 'read' | 'library' | 'ritual';

interface GlassTopBarProps {
  viewMode: AppViewMode;
  visible: boolean;
  todayGoalMet: boolean;
  onSelectTab: (tab: PrimaryTab) => void;
}

const TABS: Array<{ id: PrimaryTab; label: string }> = [
  { id: 'read', label: 'Read' },
  { id: 'library', label: 'Library' },
  { id: 'ritual', label: 'Ritual' },
];

export function GlassTopBar({
  viewMode,
  visible,
  todayGoalMet,
  onSelectTab,
}: GlassTopBarProps) {
  const isScrollPage = viewMode === 'library' || viewMode === 'ritual';
  const shouldShow = isScrollPage || visible;

  const activeIndex =
    viewMode === 'library' ? 1 : viewMode === 'ritual' ? 2 : 0;

  return (
    <header
      className={`folio-chrome fixed top-0 inset-x-0 z-30 flex items-center justify-center px-4 pb-3 ${
        isScrollPage
          ? 'pointer-events-auto border-b backdrop-blur-md'
          : 'pointer-events-none'
      } ${shouldShow ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2.5'}`}
      style={{
        paddingTop: 'max(14px, calc(env(safe-area-inset-top, 0px) + 6px))',
        ...(isScrollPage
          ? {
              backgroundColor: 'var(--header-solid-bg)',
              borderColor: 'var(--hairline)',
            }
          : {}),
      }}
    >
      {/* Centered 3-Tab Segmented Pill: Read | Library | Ritual */}
      <nav
        aria-label="Primary navigation"
        className={`liquid-glass relative p-1 rounded-full grid grid-cols-3 w-[258px] sm:w-[276px] ${
          shouldShow ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 w-[calc(33.3333%-2.67px)] rounded-full transition-transform duration-300"
          style={{
            backgroundColor: 'var(--cta-bg)',
            transform: `translateX(${activeIndex * 100}%)`,
            transitionTimingFunction: 'var(--ease-spring)',
          }}
        />

        {TABS.map((tab) => {
          const selected =
            (tab.id === 'read' && viewMode === 'read') || viewMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className="relative z-10 h-8 rounded-full font-ui text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer"
              style={{
                color: selected ? 'var(--cta-ink)' : 'var(--ink-secondary)',
              }}
            >
              <span>{tab.label}</span>
              {tab.id === 'ritual' && todayGoalMet && (
                <span
                  aria-label="Daily goal complete"
                  className="w-[6px] h-[6px] rounded-full shrink-0"
                  style={{
                    backgroundColor: '#D97736',
                    boxShadow: '0 0 6px rgba(217, 119, 54, 0.7)',
                  }}
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
