// generateBooks.js
// Books mode: every card is a book (cover, title, author) from Open Library
// (https://openlibrary.org), ordered by how many readers have logged it.
// Returns the same shape as generateGame, so the rest of the game is unchanged.

import { boardColors, shuffle } from "./generateGame";

const SEARCH_URL = "https://openlibrary.org/search.json";
const COVER_URL = (id) => `https://covers.openlibrary.org/b/id/${id}-M.jpg`;

// `q` is an Open Library search query. To add a genre, add a line here
// (subjects are listed at https://openlibrary.org/subjects).
export const BOOK_GENRES = [
  { id: "any", name: "Any genre", q: "subject:fiction OR subject:nonfiction" },
  { id: "fantasy", name: "Fantasy", q: "subject:fantasy" },
  { id: "science-fiction", name: "Science fiction", q: "subject:science_fiction" },
  { id: "mystery", name: "Mystery", q: "subject:mystery" },
  { id: "thriller", name: "Thriller", q: "subject:thrillers" },
  { id: "horror", name: "Horror", q: "subject:horror" },
  { id: "romance", name: "Romance", q: "subject:romance" },
  { id: "young-adult", name: "Young adult", q: "subject:young_adult_fiction" },
  { id: "childrens", name: "Children's", q: "subject:juvenile_fiction" },
  { id: "classics", name: "Classics", q: "subject:classics" },
  { id: "historical-fiction", name: "Historical fiction", q: "subject:historical_fiction" },
];

export const BOOK_POOLS = {
  popular: { label: "Well-known", hint: "Top 50 most read", top: 50 },
  broad: { label: "Broad", hint: "Top 200", top: 200 },
  any: { label: "Deep cuts", hint: "Anything in the top 2,000", top: null },
};
export const DEFAULT_BOOK_POOL = "broad";

const DEEP_RANGE = 2000; // "Deep cuts" samples from this many most-read books
const DEEP_PAGE = 100;
const DEEP_PAGES = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One search page. Asks for each book's best English edition so titles come
// back in English (e.g. "Die Verwandlung" -> "Metamorphosis").
async function searchBooks(q, offset, limit, onWait) {
  const params = new URLSearchParams({
    q,
    sort: "readinglog",
    lang: "en",
    fields: "key,title,author_name,author_key,cover_i,first_publish_year,editions,editions.title,editions.cover_i,editions.language",
    offset: String(offset),
    limit: String(limit),
  });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${SEARCH_URL}?${params}`);
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      const wait = Math.min(Number(res.headers.get("Retry-After")) || 5, 30);
      for (let left = wait; left > 0; left--) {
        onWait?.(left);
        await sleep(1000);
      }
      onWait?.(0);
      continue;
    }
    if (!res.ok) throw new Error(`Open Library didn't respond (HTTP ${res.status}). Try again in a minute.`);
    return (await res.json()).docs;
  }
}

// "Little Women - Complete Authorized Edition" -> "Little Women",
// "Act of Treason (Mitch Rapp Novels)" -> "Act of Treason", "Beloved: A Novel" -> "Beloved".
function cleanTitle(editionTitle, workTitle) {
  let t = (editionTitle || workTitle || "").trim();
  const work = (workTitle || "").trim();
  if (work && t.length > work.length && t.toLowerCase().startsWith(work.toLowerCase())) t = work;
  t = t.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s*:\s*a novel\s*$/i, "").trim();
  return t || work;
}

// Open Library sometimes gives an author's name in another alphabet (e.g.
// Dostoevsky in Cyrillic). Such cards get their author from the author's
// record instead, which usually has a Latin "personal_name".
// \p{M} allows accents stored as separate combining marks ("Bronte" + U+0308).
const LATIN_NAME = /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}]+$/u;

// The author's name if it's written in the Latin alphabet, else "".
// NFC joins combining accents into single characters (e + U+0308 -> ë).
function latinOrEmpty(name) {
  const n = (name || "").normalize("NFC").trim();
  return n && LATIN_NAME.test(n) ? n : "";
}

// Authors Open Library names badly (wrong, or only in another alphabet),
// keyed by Open Library author id (https://openlibrary.org/authors/<id>).
// Add to this if you spot another.
const AUTHOR_OVERRIDES = {
  OL52940A: "Mikhail Bulgakov",
  OL90792A: "Herodotus", // its record says "usa"
  OL30553A: "Sun Tzu",
  OL8364457A: "Natsu Hyuuga",
  OL5796243A: "Sergei Lukyanenko",
};

// Tidies a name taken from an author record:
// "Murakami, Haruki" -> "Haruki Murakami", "Homer." -> "Homer".
// Returns "" for names that don't look like a name (no capital letter, e.g. "usa").
function tidyRecordName(name) {
  let n = name.trim().replace(/\.+$/, "").trim();
  const m = n.match(/^([^,]+),\s*([^,]+)$/);
  if (m && !/^(jr|sr|[ivx]+)$/i.test(m[2])) n = `${m[2]} ${m[1]}`;
  return /\p{Lu}/u.test(n) ? n : "";
}

// "Fyodor Mikhaylovich Dostoyevsky" -> "Fyodor Dostoyevsky"
function shortName(full) {
  const parts = full.trim().split(/\s+/);
  return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts.join(" ");
}

async function latinAuthorName(authorKey) {
  try {
    const res = await fetch(`https://openlibrary.org/authors/${encodeURIComponent(authorKey)}.json`);
    if (!res.ok) return "";
    const author = await res.json();
    const name = [author.personal_name, author.name]
      .map((n) => tidyRecordName(latinOrEmpty(n)))
      .find(Boolean);
    return name ? shortName(name) : "";
  } catch {
    return ""; // leave the author line empty rather than fail the whole board
  }
}

// Turns search results into cards: English edition only, must have a cover,
// one card per title.
function toCards(docs, seenTitles) {
  const cards = [];
  for (const doc of docs) {
    const edition = doc.editions?.docs?.[0];
    if (!edition || !(edition.language || []).includes("eng")) continue;
    const cover = edition.cover_i || doc.cover_i;
    if (!cover) continue;
    const title = cleanTitle(edition.title, doc.title);
    if (!title) continue;
    const key = title.toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    cards.push({
      id: doc.key, // e.g. "/works/OL82563W"
      name: title,
      subtitle: AUTHOR_OVERRIDES[doc.author_key?.[0]] ?? latinOrEmpty(doc.author_name?.[0]),
      authorKey: doc.author_key?.[0] ?? null, // used to fix up non-Latin names
      image_url: COVER_URL(cover),
      year: doc.first_publish_year ?? null,
    });
  }
  return cards;
}

// Fill in missing author names for the chosen cards only, then drop the
// helper field so it isn't stored with the game.
async function withAuthorNames(cards) {
  return Promise.all(
    cards.map(async ({ authorKey, ...card }) =>
      !card.subtitle && authorKey ? { ...card, subtitle: await latinAuthorName(authorKey) } : card
    )
  );
}

export async function generateBooks(genreId, poolKey = DEFAULT_BOOK_POOL, { onWait } = {}) {
  const genre = BOOK_GENRES.find((g) => g.id === genreId) ?? BOOK_GENRES[0];
  const pool = BOOK_POOLS[poolKey] ?? BOOK_POOLS[DEFAULT_BOOK_POOL];
  const seen = new Set();
  let books;

  if (pool.top) {
    // A little extra, since some results get filtered out.
    const docs = await searchBooks(genre.q, 0, Math.ceil(pool.top * 1.5), onWait);
    books = toCards(docs, seen).slice(0, pool.top);
  } else {
    const offsets = shuffle(
      Array.from({ length: DEEP_RANGE / DEEP_PAGE }, (_, i) => i * DEEP_PAGE)
    ).slice(0, DEEP_PAGES);
    const pages = await Promise.all(offsets.map((o) => searchBooks(genre.q, o, DEEP_PAGE, onWait)));
    books = pages.flatMap((docs) => toCards(docs, seen));
  }

  if (books.length < 25) {
    throw new Error(
      `Not enough books found for ${genre.name} (${books.length} found, 25 needed). Try another genre.`
    );
  }

  return {
    year_start: null,
    year_end: null,
    difficulty: "books",
    franchise: genre.name,
    characters: await withAuthorNames(shuffle(books).slice(0, 25)),
    grid_colors: boardColors(),
  };
}
