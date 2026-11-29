import type { CompiledBook } from '@/types/folio';
import { compileTextBook } from '@/engine/compiler';

/**
 * 3 compact offline-ready public-domain-inspired starter editions so a brand-new
 * visitor with zero uploaded books (or offline) has an immediate calm Flow deck.
 * Full public-domain editions of Meditations, Sherlock Holmes, and Dorian Gray
 * stream seamlessly from Wikisource when online.
 */
interface StarterSeed {
  id: string;
  title: string;
  author: string;
  genre: string;
  blurb: string;
  manuscript: string;
}

const STARTER_SEEDS: StarterSeed[] = [
  {
    id: 'starter-quiet-leverage',
    title: 'Notes on Quiet Attention',
    author: 'Goodscroll Starter Edition',
    genre: 'Philosophy',
    blurb: 'A brief starter edition on reclaiming calm attention—drop your own EPUB or MOBI anytime.',
    manuscript: `
# Chapter I — The First Ten Cards

Most noise is not loud. It is merely unfinished thought wearing the disguise of urgency.

Before you open another feed this morning, notice what the room sounds like when nothing asks for your thumb. Clarity rarely arrives by adding one more voice to the chorus. It arrives the moment you spend five quiet minutes inside a single idea.

Attention is not a currency you spend; it is the material from which your days are cast.

Consider the watchmaker at his bench. He does not hurry the escapement wheel by leaning closer or frowning harder. His hands move at the exact speed the brass will forgive. Whenever we rush what requires stillness, we pay for the haste twice.

Drop any DRM-free EPUB, MOBI, or Markdown book in your Library to turn your own shelf into a daily reading ritual.

# Chapter II — Small Daily Rituals

Anyone can promise to read for two hours on Sunday and miss every single week. Ten calm cards a day quietly finishes twelve books a year.

What you return to daily defines what stays with you.

Build in seasons, not moods. Keep your daily ritual small enough to honor even on an ordinary Tuesday night when your energy is low.
`,
  },
];

let cachedStarterBooks: CompiledBook[] | null = null;

export function getStarterBooks(): CompiledBook[] {
  if (cachedStarterBooks) return cachedStarterBooks;

  const baseTime = Date.UTC(2026, 10, 1);
  cachedStarterBooks = STARTER_SEEDS.map((seed, index) => {
    const { book } = compileTextBook(seed.manuscript, {
      id: seed.id,
      title: seed.title,
      author: seed.author,
      genre: seed.genre,
      blurb: seed.blurb,
      source: 'starter',
    });
    return {
      ...book,
      addedAt: baseTime + index * 1000,
    };
  });

  return cachedStarterBooks;
}
