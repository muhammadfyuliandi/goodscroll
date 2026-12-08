import { describe, expect, it } from 'vitest';
import { extractWikisourceChaptersFromHtml } from '@/services/classicCatalog';
import {
  filterAndSortWikisourceSubpages,
  romanToInt,
} from '@/services/gutendexService';

describe('gutendexService chapter discovery & sorting', () => {
  it('parses Roman numerals accurately', () => {
    expect(romanToInt('I')).toBe(1);
    expect(romanToInt('IV')).toBe(4);
    expect(romanToInt('IX')).toBe(9);
    expect(romanToInt('XIII')).toBe(13);
    expect(romanToInt('XX')).toBe(20);
    expect(romanToInt('not-roman')).toBeNull();
  });

  it('sorts Arabic chapter subpages numerically instead of alphabetically', () => {
    const raw = [
      'The Sign of the Four/Chapter 1',
      'The Sign of the Four/Chapter 10',
      'The Sign of the Four/Chapter 11',
      'The Sign of the Four/Chapter 12',
      'The Sign of the Four/Chapter 2',
      'The Sign of the Four/Chapter 3',
      'The Sign of the Four/Chapter 9',
    ];

    expect(filterAndSortWikisourceSubpages(raw, 'The Sign of the Four')).toEqual([
      'The Sign of the Four/Chapter 1',
      'The Sign of the Four/Chapter 2',
      'The Sign of the Four/Chapter 3',
      'The Sign of the Four/Chapter 9',
      'The Sign of the Four/Chapter 10',
      'The Sign of the Four/Chapter 11',
      'The Sign of the Four/Chapter 12',
    ]);
  });

  it('sorts Roman numeral sections naturally and filters front/back matter', () => {
    const raw = [
      'The Art of War (Sun)/Apologies for war',
      'The Art of War (Sun)/Bibliography',
      'The Art of War (Sun)/Preface',
      'The Art of War (Sun)/Section I',
      'The Art of War (Sun)/Section IV',
      'The Art of War (Sun)/Section IX',
      'The Art of War (Sun)/Section II',
      'The Art of War (Sun)/Section V',
      'The Art of War (Sun)/Section X',
      'The Art of War (Sun)/Section XIII',
      'The Art of War (Sun)/The Commentators',
    ];

    expect(filterAndSortWikisourceSubpages(raw, 'The Art of War (Sun)')).toEqual([
      'The Art of War (Sun)/Section I',
      'The Art of War (Sun)/Section II',
      'The Art of War (Sun)/Section IV',
      'The Art of War (Sun)/Section V',
      'The Art of War (Sun)/Section IX',
      'The Art of War (Sun)/Section X',
      'The Art of War (Sun)/Section XIII',
    ]);
  });

  it('filters commentary pages and drops intermediate Book containers when leaf chapters exist', () => {
    const raw = [
      'The War of the Worlds (1898)/Book 1',
      'The War of the Worlds (1898)/Book 1/Chapter 2',
      'The War of the Worlds (1898)/Book 1/Chapter 1',
      'The War of the Worlds (1898)/Book 2',
      'The War of the Worlds (1898)/Book 2/Chapter 1',
      'The War of the Worlds (1898)/Preface',
    ];

    expect(filterAndSortWikisourceSubpages(raw, 'The War of the Worlds (1898)')).toEqual([
      'The War of the Worlds (1898)/Book 1/Chapter 1',
      'The War of the Worlds (1898)/Book 1/Chapter 2',
      'The War of the Worlds (1898)/Book 2/Chapter 1',
    ]);
  });

  it('splits single-page Wikisource HTML into chapters on h2/h3 headings', () => {
    const html = `
      <div>
        <h2>Part I</h2>
        <p>To Sherlock Holmes she is always the woman. I have seldom heard him mention her under any other name.</p>
        <p>In his eyes she eclipses and predominates the whole of her sex in every single respect.</p>
        <h2>Part II</h2>
        <p>At three o'clock precisely I was at Baker Street, but Holmes had not yet returned from his excursion.</p>
        <p>The landlady informed me that he had left the house shortly after eight o'clock in the morning.</p>
      </div>
    `;

    const chapters = extractWikisourceChaptersFromHtml(html, 'A Scandal in Bohemia');
    expect(chapters).toHaveLength(2);
    expect(chapters[0].title).toBe('Part I');
    expect(chapters[1].title).toBe('Part II');
    expect(chapters[0].paragraphs).toHaveLength(2);
    expect(chapters[1].paragraphs).toHaveLength(2);
  });
});
