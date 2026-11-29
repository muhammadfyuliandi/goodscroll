import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { compileEpubBook, compileMobiBook, compileTextBook } from '@/engine/compiler';
import { parseTextManuscript } from '@/engine/textParser';
import { decompressPalmDoc } from '@/engine/mobiParser';

function buildSyntheticMobi(htmlBody: string, options: { encrypted?: boolean; title?: string } = {}): Uint8Array {
  const encoder = new TextEncoder();
  const textBytes = encoder.encode(htmlBody);
  const titleBytes = encoder.encode(options.title ?? 'The Brass Compass');

  const mobiHeaderLen = 232;
  const fullNameOffset = 16 + mobiHeaderLen;
  const record0 = new Uint8Array(fullNameOffset + titleBytes.length);
  const r0 = new DataView(record0.buffer);

  r0.setUint16(0, 1, false);
  r0.setUint32(4, textBytes.length, false);
  r0.setUint16(8, 1, false);
  r0.setUint16(10, 4096, false);
  r0.setUint16(12, options.encrypted ? 2 : 0, false);

  record0.set([0x4d, 0x4f, 0x42, 0x49], 16);
  r0.setUint32(20, mobiHeaderLen, false);
  r0.setUint32(28, 65001, false);
  r0.setUint32(84, fullNameOffset, false);
  r0.setUint32(88, titleBytes.length, false);
  record0.set(titleBytes, fullNameOffset);

  const rec0Offset = 94;
  const rec1Offset = rec0Offset + record0.length;
  const file = new Uint8Array(rec1Offset + textBytes.length);
  const fv = new DataView(file.buffer);

  file.set(encoder.encode('BrassCompass'), 0);
  fv.setUint16(76, 2, false);
  fv.setUint32(78, rec0Offset, false);
  fv.setUint32(86, rec1Offset, false);

  file.set(record0, rec0Offset);
  file.set(textBytes, rec1Offset);
  return file;
}

describe('Manuscript Parsers (TXT, MD, EPUB, MOBI)', () => {
  it('strips Gutenberg headers and detects chapters in plain text manuscripts', () => {
    const raw = `The Project Gutenberg eBook of Clockwork Harbor
*** START OF THE PROJECT GUTENBERG EBOOK CLOCKWORK HARBOR ***

Title: Clockwork Harbor
Author: Clara Vance
Genre: Mystery

CHAPTER I

The fog rolled across the quay at dawn. Every brass compass on the pier pointed three degrees east of north.

"That isn't a storm," said the harbor master.

CHAPTER II

By afternoon, the tide had uncovered the old iron bell beneath the pier.

*** END OF THE PROJECT GUTENBERG EBOOK CLOCKWORK HARBOR ***
End of Project Gutenberg license text.`;

    const parsed = parseTextManuscript(raw, { filename: 'clockwork_harbor.txt' });
    expect(parsed.title).toBe('Clockwork Harbor');
    expect(parsed.author).toBe('Clara Vance');
    expect(parsed.genre).toBe('Mystery');
    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.chapters[0].title).toBe('Chapter I');
    expect(parsed.chapters[1].title).toBe('Chapter II');

    const { book, telemetry } = compileTextBook(raw, { filename: 'clockwork_harbor.txt' });
    expect(book.cards.length).toBeGreaterThanOrEqual(2);
    expect(telemetry.chapterCount).toBe(2);
  });

  it('compiles EPUB 3 archives and skips front-matter (praise, copyright, dedication, TOC)', () => {
    const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

    const opfXml = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>The Orbital Garden</dc:title>
    <dc:creator>Devon Sato</dc:creator>
    <dc:subject>Sci-Fi</dc:subject>
  </metadata>
  <manifest>
    <item id="praise" href="praise.xhtml" media-type="application/xhtml+xml"/>
    <item id="copy" href="copyright.xhtml" media-type="application/xhtml+xml"/>
    <item id="ded" href="dedication.xhtml" media-type="application/xhtml+xml"/>
    <item id="toc" href="contents.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="praise"/>
    <itemref idref="copy"/>
    <itemref idref="ded"/>
    <itemref idref="toc"/>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`;

    const praise = `<html><body><h1>PRAISE FOR THE ORBITAL GARDEN</h1><p>“A breathtaking triumph of imagination.” —The New York Times</p><p>“Unforgettable from the opening page.” —Publishers Weekly</p></body></html>`;
    const copyright = `<html><body><p>Copyright © 2026 Devon Sato. All rights reserved. ISBN 978-0-00-000000-0. Published by Meridian Press.</p></body></html>`;
    const dedication = `<html><body><p>For Clara, who taught me how to watch the sky.</p></body></html>`;
    const toc = `<html><body><h1>Table of Contents</h1><p>Chapter I</p><p>Chapter II</p><p>Chapter III</p><p>Chapter IV</p></body></html>`;

    const ch1 = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>Chapter 1</title></head>
  <body>
    <h1>Chapter I &mdash; Glass Soil</h1>
    <p>Every morning on Ring Four, the botanists weighed the dew collected on the curved solar glass. Nothing in orbit was ever truly wasted.</p>
    <p>&ldquo;The jasmine bloomed two hours early,&rdquo; Lin murmured.</p>
    <p>Small miracles always arrive quietly.</p>
  </body>
</html>`;

    const ch2 = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>Chapter 2</title></head>
  <body>
    <h1>Chapter II &mdash; Dawn Mirror</h1>
    <p>When the sun cleared the limb of the earth, the entire greenhouse turned warm amber for ninety unforgettable seconds.</p>
  </body>
</html>`;

    const epubBytes = zipSync({
      mimetype: strToU8('application/epub+zip'),
      'META-INF/container.xml': strToU8(containerXml),
      'OEBPS/content.opf': strToU8(opfXml),
      'OEBPS/praise.xhtml': strToU8(praise),
      'OEBPS/copyright.xhtml': strToU8(copyright),
      'OEBPS/dedication.xhtml': strToU8(dedication),
      'OEBPS/contents.xhtml': strToU8(toc),
      'OEBPS/ch1.xhtml': strToU8(ch1),
      'OEBPS/ch2.xhtml': strToU8(ch2),
    });

    const { book, telemetry } = compileEpubBook(epubBytes, 'the-orbital-garden.epub');
    expect(book.title).toBe('The Orbital Garden');
    expect(book.author).toBe('Devon Sato');
    expect(book.chapters).toHaveLength(2);
    expect(book.chapters[0].title).toBe('Chapter I — Glass Soil');
    expect(book.cards[0].paragraphs[0]).toContain('Every morning on Ring Four');
    expect(telemetry.cardCount).toBeGreaterThanOrEqual(2);
  });

  it('compiles DRM-free MOBI binary archives and rejects DRM-encrypted MOBI cleanly', () => {
    const html = `<html><body><h1>Chapter I — Meridian</h1><p>At twilight, the brass compass needle tilted three degrees toward the frozen bay and stayed completely still.</p><mbp:pagebreak/><h1>Chapter II — North</h1><p>Before sunrise, the expedition broke camp and followed the silver ridge toward open water.</p></body></html>`;
    const mobiBytes = buildSyntheticMobi(html, { title: 'The Brass Compass' });
    const { book } = compileMobiBook(mobiBytes, 'brass-compass.mobi');

    expect(book.title).toBe('The Brass Compass');
    expect(book.chapters).toHaveLength(2);
    expect(book.cards.length).toBeGreaterThanOrEqual(2);

    const decoded = new TextDecoder().decode(decompressPalmDoc(new Uint8Array([0x68, 0x69, 0xc0 | 0x61])));
    expect(decoded).toBe('hi a');

    const drmBytes = buildSyntheticMobi(html, { encrypted: true });
    expect(() => compileMobiBook(drmBytes, 'locked.mobi')).toThrow(/DRM-protected/i);
  });

  it('detects 2-level Part + Chapter hierarchy and auto-chunks unchaptered text into ~20-card Sections', () => {
    const hierarchical = `Title: The Northern Tide
Author: Clara Vance

Part I — The Harbor

Chapter 1 — Morning Bell

The morning bell rang across the quiet stone harbor while the fishermen hauled their wet hemp nets onto the timber pier.

Chapter 2 — Salt Wind

By noon a steady salt wind blew in from the open channel and rattled every brass lantern along the sea wall.

Part II — Open Water

Chapter 3 — The Crossing

At dusk the schooner cleared the outer breakwater and set its course toward the northern lighthouse.`;

    const { book: partBook } = compileTextBook(hierarchical);
    expect(partBook.tocMode).toBe('parts-and-chapters');
    expect(partBook.chapters).toHaveLength(3);
    expect(partBook.chapters[0].partTitle).toBe('Part I — The Harbor');
    expect(partBook.chapters[0].title).toBe('Chapter 1 — Morning Bell');
    expect(partBook.chapters[2].partTitle).toBe('Part II — Open Water');
    expect(partBook.cards[0].partTitle).toBe('Part I — The Harbor');
    expect(partBook.cards[0].chapterTitle).toBe('Chapter 1 — Morning Bell');

    // Unchaptered essay/notes (~72 paragraphs -> ~32 cards -> Section 1, Section 2)
    const unchapteredParagraphs = Array.from({ length: 72 }, (_, idx) =>
      `Observation ${idx + 1} explores how calm daily reading reclaims fragmented attention from endless feeds, anchoring focus in complete sentences that settle quietly in memory over decades of practice and reflection.`
    ).join('\n\n');

    const { book: sectionBook } = compileTextBook(unchapteredParagraphs, {
      title: 'Long Essay on Attention',
      source: 'pasted',
    });
    expect(sectionBook.tocMode).toBe('sections');
    expect(sectionBook.chapters.length).toBeGreaterThanOrEqual(2);
    expect(sectionBook.chapters[0].title).toBe('Section 1');
    expect(sectionBook.chapters[0].cardCount).toBe(20);
    expect(sectionBook.chapters[1].title).toBe('Section 2');
    expect(sectionBook.cards[0].chapterTitle).toBe('Section 1');
    expect(sectionBook.cards[20].chapterTitle).toBe('Section 2');
  });
});
