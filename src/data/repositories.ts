import type {
  CompiledBook,
  ReaderSettings,
  ReadingProgress,
  SavedCardEntry,
} from '@/types/folio';
import { getStarterBooks } from '@/data/starterManuscripts';

const DB_NAME = 'goodscroll-db';
const DB_VERSION = 1;
const STORE_BOOKS = 'books';
const STORE_PROGRESS = 'progress';
const STORE_SAVED = 'savedCards';
const SETTINGS_KEY = 'goodscroll:settings:v1';
const LEGACY_SETTINGS_KEY = 'folio:settings:v1';

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'oled',
  fontSize: 3,
  fontFamily: 'serif',
  ambientGlow: true,
};

export interface CatalogRepository {
  getAllBooks(): Promise<CompiledBook[]>;
  getBookById(id: string): Promise<CompiledBook | undefined>;
  saveImportedBook(book: CompiledBook): Promise<void>;
  deleteImportedBook(id: string): Promise<void>;
}

export interface ReaderStateRepository {
  getAllProgress(): Promise<Record<string, ReadingProgress>>;
  saveProgress(progress: ReadingProgress): Promise<void>;
  getSavedCards(): Promise<SavedCardEntry[]>;
  toggleSavedCard(entry: SavedCardEntry): Promise<boolean>;
  getSettings(): ReaderSettings;
  saveSettings(settings: ReaderSettings): void;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_BOOKS)) {
          db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
          db.createObjectStore(STORE_PROGRESS, { keyPath: 'bookId' });
        }
        if (!db.objectStoreNames.contains(STORE_SAVED)) {
          db.createObjectStore(STORE_SAVED, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function putInStore<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deleteFromStore(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export class LocalGoodscrollStorage implements CatalogRepository, ReaderStateRepository {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private getDb(): Promise<IDBDatabase | null> {
    if (!this.dbPromise) {
      this.dbPromise = openDatabase();
    }
    return this.dbPromise;
  }

  async getAllBooks(): Promise<CompiledBook[]> {
    const starter = getStarterBooks();
    const db = await this.getDb();
    if (!db) return starter;

    try {
      const stored = await getAllFromStore<CompiledBook>(db, STORE_BOOKS);
      const userAdded = stored
        .filter((b) => b.source !== 'starter')
        .sort((a, b) => b.addedAt - a.addedAt);
      const cachedClassics = stored
        .filter((b) => b.source === 'starter')
        .sort((a, b) => a.addedAt - b.addedAt);

      const seen = new Set<string>();
      const merged: CompiledBook[] = [];
      for (const b of [...userAdded, ...cachedClassics, ...starter]) {
        if (!seen.has(b.id)) {
          seen.add(b.id);
          merged.push(b);
        }
      }
      return merged;
    } catch {
      return starter;
    }
  }

  async getBookById(id: string): Promise<CompiledBook | undefined> {
    const all = await this.getAllBooks();
    return all.find((b) => b.id === id);
  }

  async saveImportedBook(book: CompiledBook): Promise<void> {
    const db = await this.getDb();
    if (!db) return;
    await putInStore(db, STORE_BOOKS, book);
  }

  async deleteImportedBook(id: string): Promise<void> {
    const db = await this.getDb();
    if (!db) return;
    await deleteFromStore(db, STORE_BOOKS, id);
  }

  async getAllProgress(): Promise<Record<string, ReadingProgress>> {
    const db = await this.getDb();
    if (!db) return {};
    try {
      const rows = await getAllFromStore<ReadingProgress>(db, STORE_PROGRESS);
      const map: Record<string, ReadingProgress> = {};
      for (const row of rows) {
        map[row.bookId] = row;
      }
      return map;
    } catch {
      return {};
    }
  }

  async saveProgress(progress: ReadingProgress): Promise<void> {
    const db = await this.getDb();
    if (!db) return;
    await putInStore(db, STORE_PROGRESS, progress);
  }

  async getSavedCards(): Promise<SavedCardEntry[]> {
    const db = await this.getDb();
    if (!db) return [];
    try {
      const rows = await getAllFromStore<SavedCardEntry>(db, STORE_SAVED);
      rows.sort((a, b) => b.savedAt - a.savedAt);
      return rows;
    } catch {
      return [];
    }
  }

  async toggleSavedCard(entry: SavedCardEntry): Promise<boolean> {
    const db = await this.getDb();
    if (!db) return true;
    const existing = await this.getSavedCards();
    const found = existing.some((item) => item.id === entry.id);
    if (found) {
      await deleteFromStore(db, STORE_SAVED, entry.id);
      return false;
    }
    await putInStore(db, STORE_SAVED, entry);
    return true;
  }

  getSettings(): ReaderSettings {
    if (typeof localStorage === 'undefined') return DEFAULT_READER_SETTINGS;
    try {
      const raw = localStorage.getItem(SETTINGS_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY);
      if (!raw) return DEFAULT_READER_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
      return {
        theme:
          parsed.theme && ['paper', 'light', 'sepia', 'oled'].includes(parsed.theme)
            ? parsed.theme
            : DEFAULT_READER_SETTINGS.theme,
        fontSize:
          typeof parsed.fontSize === 'number' && parsed.fontSize >= 1 && parsed.fontSize <= 5
            ? parsed.fontSize
            : DEFAULT_READER_SETTINGS.fontSize,
        fontFamily: parsed.fontFamily === 'sans' ? 'sans' : 'serif',
        ambientGlow:
          typeof parsed.ambientGlow === 'boolean'
            ? parsed.ambientGlow
            : DEFAULT_READER_SETTINGS.ambientGlow,
      };
    } catch {
      return DEFAULT_READER_SETTINGS;
    }
  }

  saveSettings(settings: ReaderSettings): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore private-browsing quota issues
    }
  }
}

export const goodscrollStorage = new LocalGoodscrollStorage();
