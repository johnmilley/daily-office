#!/usr/bin/env node
// Build site/jsdata/lessonTextKJV.js: the King James text of every lesson in the lectionary.
//
// Source: the public-domain "King James Version + Apocrypha" USFM from eBible.org
//   curl -O https://ebible.org/Scriptures/eng-kjv_usfm.zip && unzip eng-kjv_usfm.zip -d kjv-usfm
//   node build_kjv.js kjv-usfm
//
// The references come from lessonText.js, so both translations always cover the same keys.
// The KJV marks few paragraphs, so each lesson borrows its paragraph breaks from the RSVCE text.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const USFM_DIR = process.argv[2];
const RSV_JS = "site/jsdata/lessonText.js";
const OUT_JS = "site/jsdata/lessonTextKJV.js";
if (!USFM_DIR) { console.error("usage: node build_kjv.js <usfm-dir>"); process.exit(1); }

const BOOK_CODES = {
  "Genesis":"GEN","Exodus":"EXO","Leviticus":"LEV","Numbers":"NUM","Deuteronomy":"DEU","Joshua":"JOS",
  "Judges":"JDG","Ruth":"RUT","1 Samuel":"1SA","2 Samuel":"2SA","1 Kings":"1KI","2 Kings":"2KI",
  "1 Chronicles":"1CH","2 Chronicles":"2CH","Ezra":"EZR","Nehemiah":"NEH","Esther":"EST","Job":"JOB",
  "Proverbs":"PRO","Ecclesiastes":"ECC","Song of Songs":"SNG","Isaiah":"ISA","Jeremiah":"JER",
  "Lamentations":"LAM","Ezekiel":"EZK","Daniel":"DAN","Hosea":"HOS","Joel":"JOL","Amos":"AMO",
  "Obadiah":"OBA","Jonah":"JON","Micah":"MIC","Nahum":"NAM","Habakkuk":"HAB","Zephaniah":"ZEP",
  "Haggai":"HAG","Zechariah":"ZEC","Malachi":"MAL","Tobit":"TOB","Wisdom":"WIS","Sirach":"SIR",
  "Baruch":"BAR","1 Maccabees":"1MA","2 Maccabees":"2MA","2 Esdras":"2ES","Matthew":"MAT","Mark":"MRK",
  "Luke":"LUK","John":"JHN","Acts":"ACT","Romans":"ROM","1 Corinthians":"1CO","2 Corinthians":"2CO",
  "Galatians":"GAL","Ephesians":"EPH","Philippians":"PHP","Colossians":"COL","1 Thessalonians":"1TH",
  "2 Thessalonians":"2TH","1 Timothy":"1TI","2 Timothy":"2TI","Titus":"TIT","Philemon":"PHM",
  "Hebrews":"HEB","James":"JAS","1 Peter":"1PE","2 Peter":"2PE","1 John":"1JN","2 John":"2JN",
  "3 John":"3JN","Jude":"JUD","Revelation":"REV",
};
const END = 999;

// --- USFM -> { chapter: { verse: {text, para} } } ---
function cleanInline(s) {
  return s
    .replace(/\\f\s[\s\S]*?\\f\*/g, "")                        // footnotes
    .replace(/\\\+?w\s+([^|\\]*)\|[^\\]*\\\+?w\*/g, "$1")       // Strong's-tagged words
    .replace(/\\\+?nd\s+([\s\S]*?)\\\+?nd\*/g, (m, x) => "\u0001" + x + "\u0002") // divine name
    .replace(/\\\+?[a-z]+[0-9]?\*/g, "")                        // closing markers keep the following space
    .replace(/\\\+?[a-z]+[0-9]?\s?/g, "")                       // opening markers (add, wj, tl...)
    .replace(/¶\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function loadBook(code) {
  const file = fs.readdirSync(USFM_DIR).find(f => new RegExp("^\\d+-" + code + ".*\\.usfm$").test(f));
  if (!file) throw new Error("No USFM file for " + code);
  const chapters = {};
  let chapter = 0, verse = null, paraPending = true;
  for (const line of fs.readFileSync(path.join(USFM_DIR, file), "utf8").split(/\r?\n/)) {
    const marker = (line.match(/^\\([a-z]+\d?)/) || [])[1];
    if (marker === "c") {
      chapter = parseInt(line.slice(3), 10); chapters[chapter] = {}; verse = null; paraPending = true;
    } else if (marker === "p" || marker === "q1" || marker === "b" || marker === "m") {
      paraPending = true; verse = marker === "b" ? null : verse;
      const rest = line.replace(/^\\[a-z]+\d?\s*/, "");
      if (rest && !rest.startsWith("\\v") && verse) verse.raw += " " + rest;
      if (rest.startsWith("\\v")) verse = addVerses(rest);
    } else if (marker === "v") {
      verse = addVerses(line);
    } else if (!marker && verse) {
      verse.raw += " " + line;
    } else if (marker === "s1" || marker === "d" || marker === "ms1") {
      verse = null;   // editorial headings are not lesson text
    }
  }
  function addVerses(text) {
    let last = null;
    for (const part of text.split(/(?=\\v\s)/)) {
      const m = part.match(/^\\v\s+(\d+)\S*\s*([\s\S]*)$/);
      if (!m) { if (last) last.raw += " " + part; continue; }
      last = chapters[chapter][+m[1]] = { raw: m[2], para: paraPending };
      paraPending = false;
    }
    return last;
  }
  for (const c of Object.values(chapters)) for (const v of Object.values(c)) {
    v.text = cleanInline(v.raw); delete v.raw;
  }
  return chapters;
}

const books = {};
const book = name => {
  const code = BOOK_CODES[name];
  if (!code) throw new Error("Unknown book: " + name);
  return books[code] || (books[code] = loadBook(code));
};

// --- Lectionary reference -> ranges ---
function parseRef(ref) {
  const ranges = [];
  let bookName = null, chapter = null, sawVerses = false;
  const verseNum = s => { const n = parseInt(s, 10); return (/end/.test(s) || n >= 99) ? END : n; };
  for (let seg of ref.replace(/[()]/g, "").split(";")) {
    seg = seg.trim();
    const m = seg.match(/^((?:[1-3] )?[A-Za-z][A-Za-z ]*?)(?:\s+(\d.*))?$/);
    let rest = seg;
    if (m) { bookName = m[1]; rest = m[2] || ""; sawVerses = false; }
    if (!rest) { ranges.push({ book: bookName, c1: 1, v1: 1, c2: 1, v2: END }); continue; }
    let x;
    if ((x = rest.match(/^(\d+):(\d+)[a-z]?-(\d+):(\d+|end)[a-z]?$/))) {          // 3:1-4:1a
      ranges.push({ book: bookName, c1: +x[1], v1: +x[2], c2: +x[3], v2: verseNum(x[4]) }); chapter = +x[3]; sawVerses = true;
    } else if ((x = rest.match(/^(\d+):(\d+)[a-z]?-(\d+|end)[a-z]?$/))) {          // 12:20-36a
      ranges.push({ book: bookName, c1: +x[1], v1: +x[2], c2: +x[1], v2: verseNum(x[3]) }); chapter = +x[1]; sawVerses = true;
    } else if ((x = rest.match(/^(\d+):(\d+)[a-z]?$/))) {                          // 12:10
      ranges.push({ book: bookName, c1: +x[1], v1: +x[2], c2: +x[1], v2: +x[2] }); chapter = +x[1]; sawVerses = true;
    } else if ((x = rest.match(/^(\d+)-(\d+):(\d+)$/))) {                          // 5-6:10
      ranges.push({ book: bookName, c1: +x[1], v1: 1, c2: +x[2], v2: +x[3] }); chapter = +x[2]; sawVerses = true;
    } else if ((x = rest.match(/^(\d+)-(\d+|end)$/)) && sawVerses) {               // "; 19-100" = verses of the same chapter
      ranges.push({ book: bookName, c1: chapter, v1: +x[1], c2: chapter, v2: verseNum(x[2]) });
    } else if ((x = rest.match(/^(\d+)-(\d+)$/))) {                                // 5-6 = whole chapters
      ranges.push({ book: bookName, c1: +x[1], v1: 1, c2: +x[2], v2: END }); chapter = +x[2];
    } else if ((x = rest.match(/^(\d+)$/))) {                                      // 34 = whole chapter
      ranges.push({ book: bookName, c1: +x[1], v1: 1, c2: +x[1], v2: END }); chapter = +x[1]; sawVerses = false;
    } else {
      throw new Error("Cannot parse reference: " + ref);
    }
  }
  return ranges;
}

// Verses of a range as [{c, v, text, para}]. The KJV prints the Song of the Three Children apart
// from Daniel 3, where the RSVCE has it in place, so restore it between verses 23 and 24.
function versesIn(r) {
  const out = [], chapters = book(r.book);
  for (let c = r.c1; c <= r.c2; c++) {
    const verses = chapters[c];
    if (!verses) continue;
    for (const v of Object.keys(verses).map(Number).sort((a, b) => a - b)) {
      if ((c === r.c1 && v < r.v1) || (c === r.c2 && v > r.v2)) continue;
      out.push({ c, v, ...verses[v] });
      if (r.book === "Daniel" && c === 3 && v === 23 && r.v2 >= 24) {
        const song = loadBook("S3Y");
        Object.keys(song).map(Number).sort((a, b) => a - b).forEach(sc =>
          Object.keys(song[sc]).map(Number).sort((a, b) => a - b).forEach((sv, i) =>
            out.push({ c: "song", v: sv, text: song[sc][sv].text, para: i === 0 })));
      }
    }
  }
  return out;
}

// The "chapter:verse" keys that open a paragraph in the RSVCE text of this lesson.
function rsvParagraphStarts(html, ranges) {
  const starts = new Set();
  const re = /<p class="reading[^"]*">|<span class="cn">(\d+)<\/span>|<sup class="vn">(\d+)[^<]*<\/sup>/g;
  let chapter = ranges[0].c1, lastVerse = 0, seg = 0, paraEnd = -1, m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<p")) { paraEnd = re.lastIndex; continue; }
    const atParaStart = m.index === paraEnd;
    let verse;
    if (m[1]) { chapter = +m[1]; verse = 1; }
    else {
      verse = +m[2];
      if (verse < lastVerse && seg + 1 < ranges.length) chapter = ranges[++seg].c1;
    }
    lastVerse = verse;
    if (atParaStart) starts.add(chapter + ":" + verse);
  }
  return starts;
}

const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const smallCaps = w => '<span class="sc">' + w.charAt(0) + w.slice(1).toLowerCase() + "</span>";
function renderVerse(text) {
  return esc(text)
    .replace(/\u0001([\s\S]*?)\u0002/g, (m, x) => x.replace(/[A-Z]{2,}/g, smallCaps))
    .replace(/\bLORD\b/g, smallCaps("LORD"));
}

function renderLesson(ref, rsvHtml) {
  const ranges = parseRef(ref);
  const starts = rsvParagraphStarts(rsvHtml, ranges);
  const paras = [];
  ranges.forEach(r => {
    const verses = versesIn(r);
    // Some RSVCE lessons lack part of a compound reference; there, use the KJV's own paragraph marks.
    const useRsv = verses.some(v => starts.has(v.c + ":" + v.v));
    verses.forEach((verse, i) => {
      const open = i === 0 || (useRsv ? starts.has(verse.c + ":" + verse.v) : verse.para)
        || (verse.c === "song" && verse.para);
      if (open) paras.push([]);
      paras[paras.length - 1].push(renderVerse(verse.text));
    });
  });
  return paras.map(p => '<p class="reading">' + p.join(" ") + "</p>").join("");
}

// --- Build ---
const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(RSV_JS, "utf8"), ctx);
const rsv = ctx.lessonText;
const words = html => html.replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;

const out = {}, report = [];
for (const ref of Object.keys(rsv)) {
  const html = renderLesson(ref, rsv[ref]);
  if (!words(html)) { report.push(["EMPTY", ref]); continue; }
  out[ref] = html;
  const plain = rsv[ref].replace(/<sup class="vn">[^<]*<\/sup>|<span class="cn">[^<]*<\/span>/g, "");
  const ratio = words(html) / words(plain);
  if (ratio < 0.8 || ratio > 1.3) report.push([ratio.toFixed(2), ref, words(html) + " vs " + words(plain) + " words"]);
}
fs.writeFileSync(OUT_JS, "lessonTextKJV=" + JSON.stringify(out) + ";\n");
console.log("Wrote " + OUT_JS + ": " + Object.keys(out).length + "/" + Object.keys(rsv).length + " lessons");
if (report.length) { console.log("Length differs notably from the RSVCE:"); report.forEach(r => console.log("  " + r.join("  "))); }
