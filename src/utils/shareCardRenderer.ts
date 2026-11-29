import type { CompiledBook, RitualState, StoryCard } from '@/types/folio';
import { build90DayHeatmap, computeWeeklyReclaimed } from '@/data/ritualEngine';

export type ShareCardMode = 'quote' | 'reading' | 'finished' | 'ritual';
export type ShareAspect = 'story' | 'post';
export type ShareStyleTheme = 'obsidian' | 'paper' | 'sepia' | 'cover';

export interface ShareRenderOptions {
  book?: CompiledBook;
  card?: StoryCard;
  ritual?: RitualState;
  mode: ShareCardMode;
  aspect: ShareAspect;
  styleTheme: ShareStyleTheme;
  progressPercent: number;
}

interface PaletteTokens {
  bg: string;
  bgGlow: string;
  ink: string;
  secondary: string;
  muted: string;
  hairline: string;
  accent: string;
}

function getStudioPalette(book: CompiledBook | undefined, styleTheme: ShareStyleTheme): PaletteTokens {
  const hue = book?.palette.accentHue ?? 22;
  const accentHex = book?.palette.accentHex ?? '#D97745';
  const coverBg = book?.palette.coverBg ?? '#191412';
  const coverInk = book?.palette.coverInk ?? '#FAF3EC';

  switch (styleTheme) {
    case 'obsidian':
      return {
        bg: '#070709',
        bgGlow: `hsla(${hue}, 52%, 48%, 0.24)`,
        ink: '#F5F3EE',
        secondary: '#A5A39E',
        muted: '#72706B',
        hairline: 'rgba(255,255,255,0.12)',
        accent: '#D97745',
      };
    case 'sepia':
      return {
        bg: '#F3EBD8',
        bgGlow: `hsla(${hue}, 42%, 52%, 0.14)`,
        ink: '#2B2217',
        secondary: '#6F5E49',
        muted: '#9A876E',
        hairline: 'rgba(43,34,23,0.12)',
        accent: accentHex,
      };
    case 'cover':
      return {
        bg: coverBg,
        bgGlow: `hsla(${hue}, 58%, 56%, 0.34)`,
        ink: coverInk,
        secondary: 'rgba(255,255,255,0.74)',
        muted: 'rgba(255,255,255,0.52)',
        hairline: 'rgba(255,255,255,0.16)',
        accent: coverInk,
      };
    case 'paper':
    default:
      return {
        bg: '#FAF8F4',
        bgGlow: `hsla(${hue}, 44%, 52%, 0.14)`,
        ink: '#1B1A18',
        secondary: '#68635B',
        muted: '#9A948A',
        hairline: 'rgba(27,26,24,0.1)',
        accent: accentHex,
      };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }

  const consumedWords = lines.join(' ').split(/\s+/).length;
  if (consumedWords < words.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, '')}…`;
  }

  return lines;
}

function drawEditorialCover(
  ctx: CanvasRenderingContext2D,
  book: CompiledBook,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 22;

  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = book.palette.coverBg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 24);
  ctx.clip();

  const glow = ctx.createRadialGradient(x + w * 0.8, y + h * 0.18, 10, x + w * 0.8, y + h * 0.18, w * 0.9);
  glow.addColorStop(0, `hsla(${book.palette.accentHue}, 50%, 54%, 0.34)`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);

  const spine = ctx.createLinearGradient(x, y, x + w * 0.14, y);
  spine.addColorStop(0, 'rgba(255,255,255,0.16)');
  spine.addColorStop(0.32, 'rgba(0,0,0,0.2)');
  spine.addColorStop(0.55, 'rgba(255,255,255,0.08)');
  spine.addColorStop(1, 'transparent');
  ctx.fillStyle = spine;
  ctx.fillRect(x, y, w * 0.14, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, x + 20, y + 20, w - 40, h - 40, 12);
  ctx.stroke();

  ctx.fillStyle = book.palette.coverInk;
  ctx.globalAlpha = 0.68;
  ctx.textAlign = 'left';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText(book.genre.toUpperCase(), x + 46, y + 66);

  ctx.globalAlpha = 0.98;
  ctx.font = '500 42px "Newsreader", Georgia, serif';
  const titleLines = wrapTextLines(ctx, book.title, w - 92, 3);
  const titleStartY = y + h * 0.44 - ((titleLines.length - 1) * 50) / 2;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, x + 46, titleStartY + idx * 52);
  });

  ctx.fillStyle = book.palette.accentHex;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(x + 46, titleStartY + titleLines.length * 52 + 8, 46, 3);

  ctx.fillStyle = book.palette.coverInk;
  ctx.globalAlpha = 0.78;
  ctx.font = '500 19px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText(book.author.toUpperCase(), x + 46, y + h - 46);

  ctx.restore();
}

export function renderShareCardCanvas(
  canvas: HTMLCanvasElement,
  options: ShareRenderOptions
): void {
  const { book, card, ritual, mode, aspect, styleTheme, progressPercent } = options;
  const width = 1080;
  const height = aspect === 'story' ? 1920 : 1350;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const tokens = getStudioPalette(book, mode === 'ritual' ? 'obsidian' : styleTheme);

  // 1. Base editorial canvas
  ctx.fillStyle = tokens.bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Ambient top & bottom glow
  const topGlow = ctx.createRadialGradient(width * 0.5, height * 0.14, 40, width * 0.5, height * 0.14, width * 0.85);
  topGlow.addColorStop(0, tokens.bgGlow);
  topGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(width * 0.5, height * 0.88, 30, width * 0.5, height * 0.88, width * 0.72);
  bottomGlow.addColorStop(0, tokens.bgGlow);
  bottomGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural border
  ctx.strokeStyle = tokens.hairline;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 36);
  ctx.stroke();

  // Top Header Tag
  ctx.fillStyle = tokens.muted;
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'center';
  const headerLabel =
    mode === 'ritual'
      ? 'DOOMSCROLL RECLAIMED  ·  WEEKLY RITUAL'
      : mode === 'quote'
        ? `${(book?.genre ?? 'EXCERPT').toUpperCase()}  ·  HIGHLIGHT`
        : mode === 'reading'
          ? 'CURRENTLY READING'
          : 'FINISHED READING';
  ctx.fillText(headerLabel, width / 2, aspect === 'story' ? 170 : 132);

  // Accent micro rule
  ctx.fillStyle = tokens.accent;
  drawRoundedRect(ctx, width / 2 - 28, aspect === 'story' ? 196 : 156, 56, 4, 2);
  ctx.fill();

  // 3. Center Composition by Mode
  if (mode === 'ritual' && ritual) {
    const weekly = computeWeeklyReclaimed(ritual.dailyCounts, ritual.dailyMinutes);
    const heatmap = build90DayHeatmap(ritual.dailyCounts, ritual.dailyGoal);
    const heatColors: Record<0 | 1 | 2 | 3 | 4, string> = {
      0: '#1D1D22',
      1: '#56301E',
      2: '#8B4626',
      3: '#CC6837',
      4: '#EE9B5B',
    };

    const topY = aspect === 'story' ? 420 : 310;
    ctx.textAlign = 'center';
    ctx.fillStyle = tokens.ink;
    ctx.font = '500 112px "Newsreader", Georgia, serif';
    ctx.fillText(`${weekly.minutesThisWeek} mins`, width / 2, topY);

    ctx.fillStyle = tokens.secondary;
    ctx.font = '500 34px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(
      `of Goodscroll this week  ·  ${weekly.cardsThisWeek} cards read`,
      width / 2,
      topY + 72
    );

    // Streak pill
    const pillW = 360;
    const pillH = 64;
    const pillX = (width - pillW) / 2;
    const pillY = topY + 124;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 32);
    ctx.fillStyle = 'rgba(217, 119, 69, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 69, 0.42)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#EE9B5B';
    ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(`●   ${ritual.currentStreak}-day reading streak`, width / 2, pillY + 41);

    // 90-day OLED heatmap block
    const cellSize = 44;
    const gap = 14;
    const cols = 13;
    const rows = 7;
    const gridW = cols * cellSize + (cols - 1) * gap;
    const gridH = rows * cellSize + (rows - 1) * gap;
    const gridX = (width - gridW) / 2;
    const gridY = pillY + (aspect === 'story' ? 160 : 105);

    drawRoundedRect(ctx, gridX - 42, gridY - 42, gridW + 84, gridH + 84, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let col = 0; col < cols; col += 1) {
      for (let row = 0; row < rows; row += 1) {
        const cell = heatmap[col * 7 + row];
        if (!cell) continue;
        const cx = gridX + col * (cellSize + gap);
        const cy = gridY + row * (cellSize + gap);
        drawRoundedRect(ctx, cx, cy, cellSize, cellSize, 10);
        ctx.fillStyle = heatColors[cell.intensity];
        ctx.fill();
      }
    }
  } else if (mode === 'quote' && book) {
    const quoteText = card
      ? card.paragraphs.join(' ')
      : book.cards[0]?.paragraphs.join(' ') || book.blurb;

    const isShort = quoteText.length < 130;
    const fontSize = isShort ? 62 : quoteText.length < 220 ? 52 : 44;
    const lineHeight = Math.round(fontSize * 1.44);
    const maxW = width - 200;

    ctx.fillStyle = tokens.ink;
    ctx.textAlign = 'left';
    ctx.font = `${card?.beat === 'pullquote' ? 'italic ' : ''}400 ${fontSize}px "Newsreader", Georgia, serif`;

    const lines = wrapTextLines(ctx, `“${quoteText}”`, maxW, aspect === 'story' ? 11 : 8);
    const blockHeight = lines.length * lineHeight;
    const startY = height * 0.48 - blockHeight / 2 + fontSize * 0.35;

    lines.forEach((line, idx) => {
      ctx.fillText(line, 100, startY + idx * lineHeight);
    });

    const footerY = height - (aspect === 'story' ? 320 : 240);
    ctx.strokeStyle = tokens.hairline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, footerY - 36);
    ctx.lineTo(width - 100, footerY - 36);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = tokens.ink;
    ctx.font = '500 36px "Newsreader", Georgia, serif';
    ctx.fillText(book.title, 100, footerY + 18);

    ctx.fillStyle = tokens.secondary;
    ctx.font = '500 25px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(
      `${book.author}${card?.chapterTitle ? `  ·  ${card.chapterTitle}` : ''}`,
      100,
      footerY + 60
    );
  } else if (mode === 'reading' && book) {
    const coverW = aspect === 'story' ? 420 : 340;
    const coverH = Math.round(coverW * 1.46);
    const coverX = (width - coverW) / 2;
    const coverY = aspect === 'story' ? 310 : 225;

    drawEditorialCover(ctx, book, coverX, coverY, coverW, coverH);

    const infoY = coverY + coverH + (aspect === 'story' ? 110 : 78);
    ctx.textAlign = 'center';
    ctx.fillStyle = tokens.ink;
    ctx.font = '500 54px "Newsreader", Georgia, serif';
    const tLines = wrapTextLines(ctx, book.title, width - 180, 2);
    tLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, infoY + idx * 62);
    });

    const authorY = infoY + tLines.length * 62 + 8;
    ctx.fillStyle = tokens.secondary;
    ctx.font = '500 28px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(book.author, width / 2, authorY);

    const barW = 520;
    const barX = (width - barW) / 2;
    const barY = authorY + 64;
    drawRoundedRect(ctx, barX, barY, barW, 12, 6);
    ctx.fillStyle = tokens.hairline;
    ctx.fill();

    drawRoundedRect(ctx, barX, barY, Math.max(24, Math.round((barW * Math.max(4, progressPercent)) / 100)), 12, 6);
    ctx.fillStyle = tokens.accent;
    ctx.fill();

    ctx.fillStyle = tokens.muted;
    ctx.font = '600 23px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(`${progressPercent}% COMPLETE  ·  ${book.cards.length} CARDS`, width / 2, barY + 52);

    if (aspect === 'story') {
      const whisper = card?.paragraphs[0] ?? book.blurb;
      ctx.fillStyle = tokens.secondary;
      ctx.font = 'italic 400 32px "Newsreader", Georgia, serif';
      const wLines = wrapTextLines(ctx, `“${whisper}”`, width - 220, 3);
      wLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, barY + 148 + idx * 46);
      });
    }
  } else if (book) {
    const coverW = aspect === 'story' ? 390 : 320;
    const coverH = Math.round(coverW * 1.46);
    const coverX = (width - coverW) / 2;
    const coverY = aspect === 'story' ? 300 : 220;

    drawEditorialCover(ctx, book, coverX, coverY, coverW, coverH);

    const textY = coverY + coverH + (aspect === 'story' ? 115 : 80);
    ctx.textAlign = 'center';
    ctx.fillStyle = tokens.accent;
    ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText('✦   EDITION COMPLETED   ✦', width / 2, textY);

    ctx.fillStyle = tokens.ink;
    ctx.font = '500 58px "Newsreader", Georgia, serif';
    const tLines = wrapTextLines(ctx, book.title, width - 180, 2);
    tLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, textY + 74 + idx * 66);
    });

    const metaY = textY + 74 + tLines.length * 66 + 12;
    ctx.fillStyle = tokens.secondary;
    ctx.font = '500 29px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(book.author, width / 2, metaY);

    ctx.fillStyle = tokens.muted;
    ctx.font = '500 23px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(
      `${book.chapters.length} Chapters  ·  ${book.cards.length} Paced Cards  ·  ${book.estimatedMinutes} Min Flow`,
      width / 2,
      metaY + 64
    );
  }

  // 4. Bottom Goodscroll Signature Watermark
  ctx.textAlign = 'center';
  ctx.fillStyle = tokens.muted;
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText('goodscroll.app', width / 2, height - (aspect === 'story' ? 110 : 88));
}

export async function canvasToPngFile(canvas: HTMLCanvasElement, filename: string): Promise<File | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(null);
        return;
      }
      resolve(new File([blob], filename, { type: 'image/png' }));
    }, 'image/png');
  });
}
