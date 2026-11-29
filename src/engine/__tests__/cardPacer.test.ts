import { describe, expect, it } from 'vitest';
import {
  countWords,
  isDialogueParagraph,
  paceBookChapters,
  splitIntoSentences,
} from '@/engine/cardPacer';
import { getStarterBooks } from '@/data/starterManuscripts';
import {
  build90DayHeatmap,
  computeForgivingStreak,
  computeWeeklyReclaimed,
  createInitialRitualState,
  mergeRitualStates,
  recordRitualCardSwipe,
} from '@/data/ritualEngine';
import {
  mergeGuestProgressMaps,
  mergeGuestSavedCards,
  pickDefaultActiveBookId,
} from '@/hooks/useGoodscrollStore';
import { extractWikisourceParagraphs } from '@/services/classicCatalog';

describe('Smart Card Pacing, Unified Read Resolution & Forgiving Ritual Engine', () => {
  it('preserves abbreviations and initials when splitting sentences', () => {
    const sample =
      'Dr. Elena Vance met Mr. Bell at St. Giles at 8 p.m. They examined the violin closely. "Look here!" she whispered.';
    const sentences = splitIntoSentences(sample);

    expect(sentences).toHaveLength(3);
    expect(sentences[0]).toBe('Dr. Elena Vance met Mr. Bell at St. Giles at 8 p.m.');
    expect(sentences[1]).toBe('They examined the violin closely.');
    expect(sentences[2]).toBe('"Look here!" she whispered.');
  });

  it('merges orphaned epigraphs and short headers into full 45–90 word cards', () => {
    const { chapters, cards } = paceBookChapters('sample-book', [
      {
        title: 'Book II — On the Morning Mind',
        paragraphs: [
          'Written among the Quadi on the river Gran. I',
          'II.',
          'Begin the morning by saying to yourself: today I shall meet with interference, ingratitude, insolence, disloyalty, ill-will, and selfishness, all of them due to the offenders’ ignorance of what is good or evil. Yet none of these things can injure me, because no one can implicate me in what is degrading.',
          '"Did you lock the boathouse?" Mara asked quietly, her hand resting on the cold iron latch as the fog curled across the timber pier.',
          '"Twice," Jonah answered. "Which means somebody inside this harbor still carries the spare brass key from November."',
          'The lantern room stood three stories above the wet stone, its copper roof gleaming faintly in the cold drizzle. She climbed the iron spiral stairs one careful step at a time, counting the creaks beneath her boots until the harbor wind began to whistle through the cracked wooden shutter.',
          'On the oak workbench lay a fresh cedar shaving and a silver pocket watch still ticking softly toward one o’clock.',
        ],
      },
    ]);

    expect(chapters).toHaveLength(1);
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(cards[0].beat).toBe('opener');
    // Card 0 must NOT be a tiny fragment — epigraph merged into full opening passage (45–90w)
    expect(cards[0].wordCount).toBeGreaterThanOrEqual(42);
    expect(cards[0].wordCount).toBeLessThanOrEqual(96);
    expect(cards.some((c) => c.beat === 'dialogue')).toBe(true);
    expect(cards[cards.length - 1].beat).toBe('cliffhanger');

    for (const card of cards) {
      expect(card.wordCount).toBeLessThanOrEqual(100);
      expect(card.wordCount).toBeGreaterThanOrEqual(28);
    }
  });

  it('detects quoted dialogue reliably', () => {
    expect(isDialogueParagraph('“Wait until sundown,” Tariq whispered.')).toBe(true);
    expect(isDialogueParagraph('"Come to the ring," she said.')).toBe(true);
    expect(isDialogueParagraph('The harbor looked smaller in November.')).toBe(false);
  });

  it('resolves unified Read active book cleanly and extracts table-wrapped Wikisource classics', () => {
    const books = getStarterBooks();
    expect(books.length).toBeGreaterThanOrEqual(1);
    const starter = books[0];

    // Default first-time visitor opens on Starter Edition
    expect(pickDefaultActiveBookId(books, {})).toBe(starter.id);

    // Most recently read book wins when progress exists
    const personalBook = {
      ...starter,
      id: 'personal-epub-1',
      source: 'imported' as const,
      addedAt: Date.now(),
    };
    expect(pickDefaultActiveBookId([personalBook, ...books], {})).toBe('personal-epub-1');
    expect(
      pickDefaultActiveBookId([personalBook, ...books], {
        [starter.id]: { bookId: starter.id, cardIndex: 3, percent: 40, updatedAt: 5000 },
        'personal-epub-1': { bookId: 'personal-epub-1', cardIndex: 1, percent: 10, updatedAt: 1000 },
      })
    ).toBe(starter.id);

    for (const card of starter.cards) {
      expect(countWords(card.paragraphs.join(' '))).toBe(card.wordCount);
    }

    // Verify table-wrapped Wikisource HTML (such as Sun Tzu's The Art of War) preserves prose
    const artOfWarTableHtml = `
      <div class="mw-parser-output">
        <div class="ws-noexport"><style>.wst-header{color:red}</style><p>Header boilerplate note that must be ignored completely.</p></div>
        <table>
          <tbody>
            <tr>
              <td>
                <p>1. Sun Tzu said: The art of war is of vital importance to the State.</p>
                <p>2. It is a matter of life and death, a road either to safety or to ruin. Hence it is a subject of inquiry which can on no account be neglected.</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
    const extracted = extractWikisourceParagraphs(artOfWarTableHtml);
    expect(extracted).toHaveLength(2);
    expect(extracted[0]).toContain('Sun Tzu said: The art of war is of vital importance');
    expect(extracted[1]).toContain('matter of life and death');
  });

  it('enforces forgiving 1-day grace period on streaks, builds 90-day heatmap, and tracks weekly reclaimed minutes', () => {
    // Completed Nov 25, skipped Nov 26 (1-day grace), completed Nov 27 & Nov 29 (skipped Nov 28 = 1-day grace)
    const counts = {
      '2026-11-25': 12,
      '2026-11-27': 10,
      '2026-11-29': 10,
    };
    const streak = computeForgivingStreak(counts, 10, '2026-11-29');
    expect(streak.currentStreak).toBe(3);
    expect(streak.todayGoalMet).toBe(true);

    // Missing 2 consecutive days (Nov 27 & Nov 28) resets streak on Nov 29 if Nov 29 not done
    const broken = computeForgivingStreak({ '2026-11-26': 12 }, 10, '2026-11-29');
    expect(broken.currentStreak).toBe(0);

    // 1-day grace window active when yesterday missed but 2 days ago completed
    const grace = computeForgivingStreak({ '2026-11-27': 10 }, 10, '2026-11-29');
    expect(grace.currentStreak).toBe(1);
    expect(grace.graceActive).toBe(true);

    // Recording the 10th card triggers justCompletedDailyRitual exactly once
    let state = createInitialRitualState(10);
    let completedCount = 0;
    for (let i = 0; i < 12; i += 1) {
      const res = recordRitualCardSwipe(state, 24, '2026-11-29');
      state = res.nextState;
      if (res.justCompletedDailyRitual) completedCount += 1;
    }
    expect(completedCount).toBe(1);
    expect(state.currentStreak).toBe(1);

    const heatmap = build90DayHeatmap(state.dailyCounts, state.dailyGoal, '2026-11-29');
    expect(heatmap).toHaveLength(91);
    expect(heatmap[heatmap.length - 1].isToday).toBe(true);

    const weekly = computeWeeklyReclaimed(state.dailyCounts, state.dailyMinutes, '2026-11-29');
    expect(weekly.cardsThisWeek).toBe(12);
    expect(weekly.minutesThisWeek).toBeGreaterThanOrEqual(4);
  });

  it('never ends cards on semicolons or commas even for long classical sentences', () => {
    const longSemicolonSentence =
      'When you wake in the morning, tell yourself that the people you deal with today will be meddling, ungrateful, arrogant, dishonest, jealous, and surly; they are like this because they cannot tell good from evil; yet you have seen the beauty of good, and the ugliness of evil, and have recognized that the wrongdoer has a nature related to your own; not of the same blood or birth, but the same mind, and possessing a share of the divine, so none of them can hurt you, and no one can implicate you in ugliness, nor can you feel angry at your relative, or hate him.';

    const { cards } = paceBookChapters('classical-test', [
      {
        title: 'Book II',
        paragraphs: [
          'Observe always that everything is the result of change;',
          'and get used to thinking that there is nothing Nature loves so well as to change existing forms and make new ones like them.',
          longSemicolonSentence,
          'Look within, for within is the fountain of good, and it will ever bubble up if you will ever dig.',
        ],
      },
    ]);

    expect(cards.length).toBeGreaterThanOrEqual(2);
    for (const card of cards) {
      const lastParagraph = card.paragraphs[card.paragraphs.length - 1].trim();
      expect(lastParagraph).toMatch(/[.!?…]["”’')\]]*$/);
      expect(lastParagraph).not.toMatch(/[;,]["”’')\]]*$/);
    }
  });

  it('merges guest streak, reading progress, and highlights into cloud without resetting to zero', () => {
    const localRitual = {
      dailyGoal: 10,
      dailyCounts: { '2026-11-29': 7 },
      dailyMinutes: { '2026-11-29': 3.5 },
      currentStreak: 0,
      longestStreak: 1,
      updatedAt: 2000,
    };
    const emptyCloudRitual = {
      dailyGoal: 10,
      dailyCounts: {},
      dailyMinutes: {},
      currentStreak: 0,
      longestStreak: 0,
      updatedAt: 1000,
    };
    const mergedRitual = mergeRitualStates(localRitual, emptyCloudRitual);
    expect(mergedRitual.dailyCounts['2026-11-29']).toBe(7);
    expect(mergedRitual.longestStreak).toBe(1);

    const { merged: mergedProgress, toPushCloud: progressPush } = mergeGuestProgressMaps(
      {
        'classic-marcus-meditations': {
          bookId: 'classic-marcus-meditations',
          cardIndex: 6,
          percent: 35,
          updatedAt: 1500,
        },
      },
      {
        'classic-marcus-meditations': {
          bookId: 'classic-marcus-meditations',
          cardIndex: 0,
          percent: 0,
          updatedAt: 1900,
        },
      }
    );
    expect(mergedProgress['classic-marcus-meditations'].cardIndex).toBe(6);
    expect(progressPush).toHaveLength(1);

    const { merged: mergedHighlights, toPushCloud: savedPush } = mergeGuestSavedCards(
      [
        {
          id: 'b1:c1',
          bookId: 'b1',
          bookTitle: 'Meditations',
          bookAuthor: 'Marcus Aurelius',
          cardId: 'c1',
          cardIndex: 0,
          chapterTitle: 'Book II',
          beat: 'opener',
          paragraphs: ['Waste no more time arguing about what a good man should be. Be one.'],
          accentHex: '#D97745',
          savedAt: 2000,
        },
      ],
      []
    );
    expect(mergedHighlights).toHaveLength(1);
    expect(savedPush).toHaveLength(1);
  });
});
