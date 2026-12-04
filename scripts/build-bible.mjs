// Builds the in-app Bible's text: one small JSON file per chapter, at public/bible-data/<version>/<book>/<chapter>.json,
// served as static files (cached for good by the CDN and the service worker). See src/features/bible/lib/bibleData.ts.
//
// The sources are eBible.org's public-domain "VPL" downloads (one verse per line: "JOH 3:16 For God so loved…"):
//   KJV  https://ebible.org/Scriptures/eng-kjv_vpl.zip  → eng-kjv_vpl.txt
//   BSB  https://ebible.org/Scriptures/engbsb_vpl.zip   → engbsb_vpl.txt
// Download and unzip them anywhere outside the project, then:
//   node scripts/build-bible.mjs kjv=/path/to/eng-kjv_vpl.txt bsb=/path/to/engbsb_vpl.txt
//
// Each chapter file is { "verses": [[number, text], …] }. Verses keep their own numbers because some translations
// leave a few out (the BSB has no Matthew 17:21, for one). In the KJV, words the translators supplied stay in
// [square brackets], which the reader shows in italics as printed KJV Bibles do; its ¶ paragraph marks are dropped.

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const outRoot = path.join(root, "public/bible-data");
const books = JSON.parse(await readFile(path.join(root, "src/features/bible/lib/books.json"), "utf8"));
const bookByCode = new Map(books.map((book) => [book.code, book]));

const sources = process.argv.slice(2).map((arg) => {
  const [version, file] = arg.split("=");
  if (!version || !file) throw new Error(`Expected version=path, got "${arg}"`);
  return { version: version.toLowerCase(), file };
});
if (sources.length === 0) throw new Error("Usage: node scripts/build-bible.mjs kjv=<eng-kjv_vpl.txt> bsb=<engbsb_vpl.txt>");

const clean = (text) => text.replace(/¶\s*/g, "").replace(/\s+/g, " ").trim();

for (const { version, file } of sources) {
  // chapters: "john/3" → [[16, "For God so loved…"], …]
  const chapters = new Map();
  for (const line of (await readFile(file, "utf8")).split(/\r?\n/)) {
    const match = line.match(/^(\S+) (\d+):(\d+) (.*)$/);
    if (!match) continue;
    const [, code, chapter, verse, text] = match;
    const book = bookByCode.get(code);
    if (!book) continue; // the Apocrypha, which the app doesn't carry
    const key = `${book.slug}/${chapter}`;
    if (!chapters.has(key)) chapters.set(key, []);
    chapters.get(key).push([Number(verse), clean(text)]);
  }

  // Every chapter of every book must be there, or the reader would show gaps.
  const expected = books.reduce((sum, book) => sum + book.chapters, 0);
  for (const book of books) {
    for (let chapter = 1; chapter <= book.chapters; chapter++) {
      if (!chapters.has(`${book.slug}/${chapter}`)) throw new Error(`${version}: missing ${book.name} ${chapter}`);
    }
  }
  if (chapters.size !== expected) throw new Error(`${version}: ${chapters.size} chapters, expected ${expected}`);

  const outDir = path.join(outRoot, version);
  await rm(outDir, { recursive: true, force: true });
  let verses = 0;
  for (const [key, list] of chapters) {
    const target = path.join(outDir, `${key}.json`);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify({ verses: list }));
    verses += list.length;
  }
  console.log(`${version}: ${chapters.size} chapters, ${verses} verses → ${path.relative(root, outDir)}`);
}
