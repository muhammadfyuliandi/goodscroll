import type { BookPalette } from '@/types/folio';

const EDITORIAL_PALETTES: BookPalette[] = [
  {
    accentHue: 14,
    accentHex: '#B55B3D',
    coverBg: '#2B1B16',
    coverInk: '#FAF3EC',
    coverStyle: 'editorial',
  },
  {
    accentHue: 212,
    accentHex: '#35648F',
    coverBg: '#162333',
    coverInk: '#EEF4FA',
    coverStyle: 'classic',
  },
  {
    accentHue: 154,
    accentHex: '#356E57',
    coverBg: '#162922',
    coverInk: '#EEF6F2',
    coverStyle: 'minimal',
  },
  {
    accentHue: 36,
    accentHex: '#9E6B2B',
    coverBg: '#292014',
    coverInk: '#FBF4E8',
    coverStyle: 'classic',
  },
  {
    accentHue: 278,
    accentHex: '#6F4C86',
    coverBg: '#23182B',
    coverInk: '#F5EFFA',
    coverStyle: 'modern',
  },
  {
    accentHue: 354,
    accentHex: '#9B3F46',
    coverBg: '#2B1618',
    coverInk: '#FBF0F1',
    coverStyle: 'editorial',
  },
  {
    accentHue: 192,
    accentHex: '#2E6E78',
    coverBg: '#14282C',
    coverInk: '#EDF6F8',
    coverStyle: 'modern',
  },
  {
    accentHue: 222,
    accentHex: '#4E5D75',
    coverBg: '#1D222B',
    coverInk: '#F2F4F8',
    coverStyle: 'minimal',
  },
];

const GENRE_HINTS: Record<string, number> = {
  philosophy: 3, // Burnished Ochre
  mystery: 1, // Aegean Ink
  detective: 1,
  fiction: 0, // Terracotta Clay
  literary: 5, // Oxblood Rose
  'sci-fi': 6, // Celadon Mist
  science: 6,
  romance: 4, // Nocturne Plum
  classic: 5,
  strategy: 2, // Botanical Sage
  history: 7, // Archival Slate
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function generateBookPalette(title: string, author: string, genre = ''): BookPalette {
  const normalizedGenre = genre.toLowerCase();
  for (const [key, idx] of Object.entries(GENRE_HINTS)) {
    if (normalizedGenre.includes(key)) {
      const salt = hashString(`${title}:${author}`) % 2;
      const chosen = EDITORIAL_PALETTES[(idx + (salt === 0 ? 0 : 0)) % EDITORIAL_PALETTES.length];
      return { ...chosen };
    }
  }
  const index = hashString(`${title.toLowerCase()}::${author.toLowerCase()}`) % EDITORIAL_PALETTES.length;
  return { ...EDITORIAL_PALETTES[index] };
}
