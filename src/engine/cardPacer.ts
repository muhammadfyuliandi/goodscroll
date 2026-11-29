import type {
  BookChapter,
  CardBeatType,
  RawChapter,
  StoryCard,
  TocMode,
} from '@/types/folio';

const ABBREVIATIONS = new Set([
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
  'st',
  'sr',
  'jr',
  'no',
  'fig',
  'vs',
  'etc',
  'gen',
  'col',
  'capt',
  'lt',
  'rev',
  'hon',
  'vol',
  'ch',
  'pp',
  'est',
]);

// Target 45–90 words per card (8–12s satisfying read) with gentle rhythmic variation
const RHYTHM_WAVE = [66, 56, 78, 52, 72];
const MIN_FULL_CARD_WORDS = 42;
const HARD_MAX_WORDS = 92;

const TERMINAL_PUNCTUATION_RE = /[.!?…]["”’')\]]*$/;
const NON_TERMINAL_CLAUSE_END_RE = /[;,:—–-]["”’')\]]*$/;

const HOOK_PIVOT_RE =
  /\b(never|always|secret|truth|suddenly|remember|nothing|everything|before|until|alone|shadow|strange|impossible|moment|tonight|fear|mind|power|fate|death|dream|war|victory|time|love)\b/i;

const ORPHAN_EPIGRAPH_RE =
  /^(?:[IVXLCDM]{1,6}\.?|\d{1,3}\.?|(?:chapter|book|part|section|letter|prologue|epilogue)\b.*|written\s+(?:at|in|among)\b.*)$/i;

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function splitIntoSentences(paragraph: string): string[] {
  const clean = paragraph.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '…') continue;

    let end = i;
    while (end + 1 < clean.length && /[.!?…"”'’)\]]/.test(clean[end + 1])) {
      end += 1;
    }

    const nextIdx = end + 1;
    const isAtEnd = nextIdx >= clean.length;
    const hasSpaceAfter = !isAtEnd && /\s/.test(clean[nextIdx]);

    if (!isAtEnd && !hasSpaceAfter) {
      i = end;
      continue;
    }

    if (ch === '.') {
      const before = clean.slice(start, i);
      const lastToken = before.split(/[\s(“"‘']+/).pop()?.replace(/[^a-zA-Z]/g, '') ?? '';
      if (lastToken.length === 1 || ABBREVIATIONS.has(lastToken.toLowerCase())) {
        i = end;
        continue;
      }
    }

    if (!isAtEnd) {
      const nextChar = clean.slice(nextIdx).trimStart()[0] ?? '';
      if (nextChar && /^[a-z]/.test(nextChar)) {
        i = end;
        continue;
      }
    }

    const piece = clean.slice(start, end + 1).trim();
    if (piece) sentences.push(piece);
    start = nextIdx;
    while (start < clean.length && /\s/.test(clean[start])) start += 1;
    i = start - 1;
  }

  if (start < clean.length) {
    const tail = clean.slice(start).trim();
    if (tail) sentences.push(tail);
  }

  return sentences;
}

/**
 * Cards must ALWAYS end on terminal punctuation (., !, ?, …) — never on
 * semicolons (;), commas (,), or mid-sentence clauses. Keep long sentences whole.
 */
function keepWholeSentence(sentence: string): string[] {
  return [sentence];
}

function endsWithNonTerminalPunctuation(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (TERMINAL_PUNCTUATION_RE.test(trimmed)) return false;
  return NON_TERMINAL_CLAUSE_END_RE.test(trimmed);
}

export function isDialogueParagraph(paragraph: string): boolean {
  const trimmed = paragraph.trim();
  if (/^[“"‘'—]/.test(trimmed)) return true;
  const quoteMatches = trimmed.match(/[“"][^”"]+[”"]/g);
  if (!quoteMatches) return false;
  const quotedWords = quoteMatches.reduce((acc, q) => acc + countWords(q), 0);
  return quotedWords / Math.max(1, countWords(trimmed)) >= 0.45;
}

export function isOrphanFragmentOrEpigraph(paragraph: string): boolean {
  const trimmed = paragraph.trim();
  const words = countWords(trimmed);
  if (words <= 4) return true;
  if (ORPHAN_EPIGRAPH_RE.test(trimmed) && words <= 18) return true;
  // Trailing lone Roman numeral or section stamp like "... on the river Gran. I"
  if (words <= 14 && /\s+[IVXLCDM]{1,4}\.?$/.test(trimmed)) return true;
  // Short line lacking sentence-ending punctuation (header/subhead/location stamp)
  if (words <= 15 && !/[.!?…]["”’']?$/.test(trimmed)) return true;
  return false;
}

/**
 * Only genuine, resonant standalone aphorisms (14–26 words, complete sentence,
 * never headers/epigraphs/Roman numerals) qualify as rare pull-quote beats.
 */
export function isPullQuoteCandidate(text: string): boolean {
  const trimmed = text.trim();
  const words = countWords(trimmed);
  if (words < 14 || words > 26) return false;
  if (isOrphanFragmentOrEpigraph(trimmed)) return false;
  if (isDialogueParagraph(trimmed)) return false;
  if (/\b(?:chapter|book|part|section|written\s+(?:at|in|among))\b/i.test(trimmed)) return false;
  return /[.!?…]["”’']?$/.test(trimmed);
}

/**
 * Pre-pass: cleans lone Roman numerals / section numbers and merges tiny
 * epigraphs or short header fragments into the following prose paragraph so
 * no card ever opens or strands on a 1-line fragment.
 */
function preprocessChapterParagraphs(rawParagraphs: string[]): string[] {
  const cleaned: string[] = [];
  let pendingLeadIn = '';

  for (const raw of rawParagraphs) {
    // Strip leading bare Roman/digit section stamps like "1. " or "I. " only when standalone
    const trimmed = raw.replace(/\s+/g, ' ').trim();
    if (!trimmed) continue;

    // Drop pure section-number lines ("I", "II.", "3.") completely
    if (/^(?:[IVXLCDM]{1,6}|\d{1,3})\.?$/.test(trimmed)) {
      continue;
    }

    if (isOrphanFragmentOrEpigraph(trimmed)) {
      // Strip stray trailing Roman numeral ("Written among the Quadi on the river Gran. I" -> clean)
      const normalizedLead = trimmed.replace(/\s+[IVXLCDM]{1,4}\.?$/, '').trim();
      if (normalizedLead) {
        pendingLeadIn = pendingLeadIn ? `${pendingLeadIn} ${normalizedLead}` : normalizedLead;
      }
      continue;
    }

    if (pendingLeadIn) {
      const separator = /[.!?…—:;,-]$/.test(pendingLeadIn) ? ' ' : ' — ';
      const combined = `${pendingLeadIn}${separator}${trimmed}`;
      pendingLeadIn = '';
      if (endsWithNonTerminalPunctuation(combined)) {
        pendingLeadIn = combined;
      } else {
        cleaned.push(combined);
      }
    } else if (endsWithNonTerminalPunctuation(trimmed)) {
      pendingLeadIn = trimmed;
    } else {
      cleaned.push(trimmed);
    }
  }

  if (pendingLeadIn) {
    if (cleaned.length > 0) {
      cleaned[cleaned.length - 1] = `${cleaned[cleaned.length - 1]} ${pendingLeadIn}`;
    } else {
      cleaned.push(pendingLeadIn);
    }
  }

  return cleaned;
}

export function computeHookScore(
  paragraphs: string[],
  beat: CardBeatType,
  chapterCardIndex: number,
  chapterIndex: number
): number {
  const joined = paragraphs.join(' ');
  const words = countWords(joined);
  let score = 46;

  if (words >= 42 && words <= 88) score += 18;
  else if (words >= 18 && words <= 94) score += 10;
  else score -= 10;

  if (chapterIndex === 0 && chapterCardIndex <= 2) score += 18;
  else if (chapterCardIndex <= 1) score += 10;

  if (beat === 'pullquote') score += 14;
  if (beat === 'dialogue') score += 9;
  if (beat === 'opener') score += 12;

  if (/[?]/.test(joined)) score += 7;
  if (/—/.test(joined)) score += 5;
  if (HOOK_PIVOT_RE.test(joined)) score += 8;

  return Math.max(0, Math.min(100, Math.round(score)));
}

interface DraftCard {
  beat: CardBeatType;
  paragraphs: string[];
}

function draftWordCount(card: DraftCard): number {
  return card.paragraphs.reduce((acc, p) => acc + countWords(p), 0);
}

function paceChapterParagraphs(rawParagraphs: string[]): DraftCard[] {
  const paragraphs = preprocessChapterParagraphs(rawParagraphs);
  const drafts: DraftCard[] = [];
  let cardsSincePullquote = 4;
  let waveIndex = 0;
  let i = 0;

  while (i < paragraphs.length) {
    const para = paragraphs[i].trim();
    if (!para) {
      i += 1;
      continue;
    }

    const isFirstCard = drafts.length === 0;

    // 1. Chapter Opener Beat — full, rich 45–80 word opening thought (never a tiny fragment!)
    if (isFirstCard) {
      const openerParagraphs: string[] = [];
      let words = 0;

      while (i < paragraphs.length && words < 52 && openerParagraphs.length < 2) {
        const current = paragraphs[i].trim();
        if (!current) {
          i += 1;
          continue;
        }
        const sentences = splitIntoSentences(current).flatMap(keepWholeSentence);
        const picked: string[] = [];

        for (const s of sentences) {
          const sw = countWords(s);
          if (words >= 45 && words + sw > 92) break;
          picked.push(s);
          words += sw;
          if (words >= 58) break;
        }

        if (picked.length > 0) {
          openerParagraphs.push(picked.join(' '));
        }

        const remaining = sentences.slice(picked.length);
        if (remaining.length > 0) {
          paragraphs.splice(i, 1, remaining.join(' '));
          break;
        } else {
          i += 1;
        }
      }

      if (openerParagraphs.length > 0) {
        drafts.push({ beat: 'opener', paragraphs: openerParagraphs });
        cardsSincePullquote = 1;
      }
      continue;
    }

    // 2. Dialogue Beat — group rapid exchanges cleanly toward ~45–85 words
    if (isDialogueParagraph(para)) {
      const turns: string[] = [];
      let totalWords = 0;

      while (i < paragraphs.length && turns.length < 4) {
        const candidate = paragraphs[i].trim();
        if (!candidate || !isDialogueParagraph(candidate)) break;
        const w = countWords(candidate);

        if (turns.length === 0 && w > HARD_MAX_WORDS) {
          const chunks = splitIntoSentences(candidate).flatMap(keepWholeSentence);
          let buf: string[] = [];
          let bufWords = 0;
          for (const s of chunks) {
            const sw = countWords(s);
            if (buf.length > 0 && bufWords + sw > 78) {
              drafts.push({ beat: 'dialogue', paragraphs: [buf.join(' ')] });
              cardsSincePullquote += 1;
              buf = [s];
              bufWords = sw;
            } else {
              buf.push(s);
              bufWords += sw;
            }
          }
          if (buf.length > 0) {
            drafts.push({ beat: 'dialogue', paragraphs: [buf.join(' ')] });
            cardsSincePullquote += 1;
          }
          i += 1;
          turns.length = 0;
          break;
        }

        if (turns.length > 0 && totalWords + w > 84) break;
        turns.push(candidate);
        totalWords += w;
        i += 1;
      }

      if (turns.length > 0) {
        drafts.push({ beat: 'dialogue', paragraphs: turns });
        cardsSincePullquote += 1;
      }
      continue;
    }

    // 3. Rare Resonant Pull-Quote Beat (strictly >= 14 words, complete sentence, spaced out)
    if (cardsSincePullquote >= 4 && isPullQuoteCandidate(para)) {
      drafts.push({ beat: 'pullquote', paragraphs: [para] });
      cardsSincePullquote = 0;
      i += 1;
      continue;
    }

    // 4. Narrative Beat — target 45–90 words on crisp sentence boundaries
    const targetWords = RHYTHM_WAVE[waveIndex % RHYTHM_WAVE.length];
    waveIndex += 1;

    const sentences = splitIntoSentences(para).flatMap(keepWholeSentence);

    if (countWords(para) > targetWords) {
      let currentSentences: string[] = [];
      let currentWords = 0;

      for (const sentence of sentences) {
        const sw = countWords(sentence);
        if (currentSentences.length > 0 && currentWords + sw > targetWords && currentWords >= MIN_FULL_CARD_WORDS) {
          drafts.push({ beat: 'narrative', paragraphs: [currentSentences.join(' ')] });
          cardsSincePullquote += 1;
          currentSentences = [sentence];
          currentWords = sw;
        } else if (currentSentences.length > 0 && currentWords + sw > HARD_MAX_WORDS) {
          drafts.push({ beat: 'narrative', paragraphs: [currentSentences.join(' ')] });
          cardsSincePullquote += 1;
          currentSentences = [sentence];
          currentWords = sw;
        } else {
          currentSentences.push(sentence);
          currentWords += sw;
        }
      }

      if (currentSentences.length > 0) {
        drafts.push({ beat: 'narrative', paragraphs: [currentSentences.join(' ')] });
        cardsSincePullquote += 1;
      }

      i += 1;
      continue;
    }

    // Pack consecutive prose paragraphs until reaching a satisfying 45–88 word card
    const cardParagraphs: string[] = [para];
    let cardWords = countWords(para);
    i += 1;

    while (i < paragraphs.length && cardParagraphs.length < 3) {
      const next = paragraphs[i].trim();
      if (!next) {
        i += 1;
        continue;
      }
      if (isDialogueParagraph(next) && cardWords >= MIN_FULL_CARD_WORDS) break;
      if (cardsSincePullquote >= 4 && cardWords >= MIN_FULL_CARD_WORDS && isPullQuoteCandidate(next)) {
        break;
      }

      const nw = countWords(next);
      if (cardWords + nw <= Math.min(targetWords + 16, HARD_MAX_WORDS)) {
        cardParagraphs.push(next);
        cardWords += nw;
        i += 1;
      } else {
        break;
      }
    }

    drafts.push({ beat: 'narrative', paragraphs: cardParagraphs });
    cardsSincePullquote += 1;
  }

  // Post-pass: eliminate any stranded tiny non-pullquote cards (< 28 words) by folding into neighbor
  const consolidated: DraftCard[] = [];
  for (let idx = 0; idx < drafts.length; idx += 1) {
    const current = drafts[idx];
    const wc = draftWordCount(current);

    if (
      current.beat !== 'pullquote' &&
      wc < 28 &&
      consolidated.length > 0 &&
      draftWordCount(consolidated[consolidated.length - 1]) + wc <= HARD_MAX_WORDS + 8
    ) {
      consolidated[consolidated.length - 1].paragraphs.push(...current.paragraphs);
    } else if (
      current.beat !== 'pullquote' &&
      wc < 28 &&
      idx + 1 < drafts.length &&
      drafts[idx + 1].beat !== 'pullquote' &&
      draftWordCount(drafts[idx + 1]) + wc <= HARD_MAX_WORDS + 8
    ) {
      drafts[idx + 1].paragraphs.unshift(...current.paragraphs);
    } else {
      consolidated.push(current);
    }
  }

  // Upgrade the closing card of a multi-card chapter into a smooth cliffhanger/turn beat
  if (consolidated.length >= 2) {
    const last = consolidated[consolidated.length - 1];
    if (last.beat === 'narrative' || last.beat === 'dialogue') {
      last.beat = 'cliffhanger';
    }
  }

  return consolidated;
}

const CARDS_PER_SYNTHETIC_SECTION = 20;

export function paceBookChapters(
  bookId: string,
  rawChapters: RawChapter[],
  options: { hasExplicitChapters?: boolean } = {}
): {
  chapters: BookChapter[];
  cards: StoryCard[];
  totalWords: number;
  tocMode: TocMode;
} {
  const chapters: BookChapter[] = [];
  const cards: StoryCard[] = [];
  let totalWords = 0;

  // Unchaptered TXT / MD / Pasted Text: auto-group into clean ~20-card sections ("Section 1", "Section 2", ...)
  if (options.hasExplicitChapters === false) {
    const allParagraphs = rawChapters.flatMap((ch) => ch.paragraphs);
    const allDrafts = paceChapterParagraphs(allParagraphs);

    const sectionGroups: DraftCard[][] = [];
    for (let start = 0; start < allDrafts.length; start += CARDS_PER_SYNTHETIC_SECTION) {
      const slice = allDrafts.slice(start, start + CARDS_PER_SYNTHETIC_SECTION);
      if (sectionGroups.length > 0 && slice.length <= 4) {
        // Fold tiny trailing remainder into previous section so no section feels truncated
        sectionGroups[sectionGroups.length - 1].push(...slice);
      } else {
        sectionGroups.push(slice);
      }
    }

    if (sectionGroups.length === 0) {
      sectionGroups.push([{ beat: 'opener', paragraphs: ['(Empty manuscript)'] }]);
    }

    sectionGroups.forEach((group, sectionIndex) => {
      const sectionTitle = `Section ${sectionIndex + 1}`;
      const startCardIndex = cards.length;

      group.forEach((draft, chapterCardIndex) => {
        const wordCount = draft.paragraphs.reduce((acc, p) => acc + countWords(p), 0);
        totalWords += wordCount;

        let beat = draft.beat;
        if (chapterCardIndex === 0 && beat !== 'pullquote') {
          beat = 'opener';
        } else if (
          group.length >= 2 &&
          chapterCardIndex === group.length - 1 &&
          (beat === 'narrative' || beat === 'dialogue')
        ) {
          beat = 'cliffhanger';
        }

        const hookScore = computeHookScore(draft.paragraphs, beat, chapterCardIndex, sectionIndex);
        if (beat === 'narrative' && chapterCardIndex <= 2 && hookScore >= 72) {
          beat = 'hook';
        }

        const cardIndex = cards.length;
        cards.push({
          id: `${bookId}-c${sectionIndex}-${chapterCardIndex}`,
          bookId,
          chapterIndex: sectionIndex,
          chapterTitle: sectionTitle,
          cardIndex,
          chapterCardIndex,
          beat,
          paragraphs: draft.paragraphs,
          wordCount,
          estimatedSeconds: Math.max(6, Math.round((wordCount / 220) * 60)),
          hookScore,
        });
      });

      chapters.push({
        index: sectionIndex,
        title: sectionTitle,
        startCardIndex,
        cardCount: cards.length - startCardIndex,
      });
    });

    return { chapters, cards, totalWords, tocMode: 'sections' };
  }

  const hasPartHierarchy =
    rawChapters.length > 1 && rawChapters.some((ch) => Boolean(ch.partTitle));
  const tocMode: TocMode = hasPartHierarchy ? 'parts-and-chapters' : 'chapters';

  rawChapters.forEach((rawChapter, chapterIndex) => {
    const startCardIndex = cards.length;
    const drafts = paceChapterParagraphs(rawChapter.paragraphs);
    const partTitle = hasPartHierarchy ? rawChapter.partTitle : undefined;

    drafts.forEach((draft, chapterCardIndex) => {
      const wordCount = draft.paragraphs.reduce((acc, p) => acc + countWords(p), 0);
      totalWords += wordCount;

      let beat = draft.beat;
      const hookScore = computeHookScore(draft.paragraphs, beat, chapterCardIndex, chapterIndex);

      if (beat === 'narrative' && chapterCardIndex <= 2 && hookScore >= 72) {
        beat = 'hook';
      }

      const cardIndex = cards.length;
      cards.push({
        id: `${bookId}-c${chapterIndex}-${chapterCardIndex}`,
        bookId,
        chapterIndex,
        chapterTitle: rawChapter.title,
        ...(partTitle ? { partTitle } : {}),
        cardIndex,
        chapterCardIndex,
        beat,
        paragraphs: draft.paragraphs,
        wordCount,
        estimatedSeconds: Math.max(6, Math.round((wordCount / 220) * 60)),
        hookScore,
      });
    });

    chapters.push({
      index: chapterIndex,
      title: rawChapter.title,
      ...(partTitle ? { partTitle } : {}),
      startCardIndex,
      cardCount: cards.length - startCardIndex,
    });
  });

  return { chapters, cards, totalWords, tocMode };
}
