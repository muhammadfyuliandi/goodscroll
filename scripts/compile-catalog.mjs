#!/usr/bin/env node
/**
 * Folio Mass-Production Catalog Compiler
 *
 * Compiles a directory of raw `.txt`, `.md`, and `.epub` manuscripts into
 * CDN-ready static JSON book bundles + a master `manifest.json`.
 *
 * Usage:
 *   node scripts/compile-catalog.mjs --input ./raw-books --output ./dist-catalog
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = { input: null, output: path.join(projectRoot, 'dist-catalog') };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--input' && argv[i + 1]) {
      args.input = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i] === '--output' && argv[i + 1]) {
      args.output = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return args;
}

async function loadCompiler() {
  // Dynamically bundle/execute our shared TypeScript engine via Vite's SSR module runner
  const { createServer } = await import('vite');
  const server = await createServer({
    root: projectRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  const compiler = await server.ssrLoadModule('/src/engine/compiler.ts');
  return {
    compiler,
    close: () => server.close(),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.input || !fs.existsSync(args.input)) {
    console.error('Usage: node scripts/compile-catalog.mjs --input <folder> [--output <folder>]');
    process.exit(1);
  }

  const entries = fs
    .readdirSync(args.input, { withFileTypes: true })
    .filter((d) => d.isFile() && /\.(txt|md|markdown|epub)$/i.test(d.name))
    .map((d) => d.name)
    .sort();

  if (entries.length === 0) {
    console.log(`No .txt, .md, or .epub files found in ${args.input}`);
    process.exit(0);
  }

  const booksDir = path.join(args.output, 'books');
  fs.mkdirSync(booksDir, { recursive: true });

  const { compiler, close } = await loadCompiler();
  const manifestEntries = [];

  try {
    for (const filename of entries) {
      const fullPath = path.join(args.input, filename);
      const ext = path.extname(filename).toLowerCase();
      let result;

      if (ext === '.epub') {
        const buffer = fs.readFileSync(fullPath);
        result = compiler.compileEpubBook(new Uint8Array(buffer), filename, { source: 'remote' });
      } else {
        const text = fs.readFileSync(fullPath, 'utf8');
        result = compiler.compileTextBook(text, { filename, source: 'remote' });
      }

      const { book, telemetry } = result;
      const outFile = path.join(booksDir, `${book.id}.json`);
      fs.writeFileSync(outFile, JSON.stringify(book, null, 2), 'utf8');

      manifestEntries.push({
        id: book.id,
        title: book.title,
        author: book.author,
        genre: book.genre,
        blurb: book.blurb,
        palette: book.palette,
        chapters: book.chapters.length,
        cards: book.cards.length,
        totalWords: book.totalWords,
        estimatedMinutes: book.estimatedMinutes,
        bundlePath: `books/${book.id}.json`,
      });

      console.log(
        `Compiled "${book.title}" -> ${telemetry.chapterCount} ch, ${telemetry.cardCount} cards (${telemetry.compileMs}ms)`
      );
    }

    const manifest = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      bookCount: manifestEntries.length,
      books: manifestEntries,
    };

    fs.writeFileSync(path.join(args.output, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`\nCatalog manifest written to ${path.join(args.output, 'manifest.json')}`);
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
