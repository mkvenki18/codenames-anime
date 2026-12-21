// generateGame.js
// Called front-side when starting a new game.
// Params: yearStart, yearEnd, difficulty ("casual" | "normal" | "hardcore" | "franchise"),
//         franchiseId (only for "franchise": an id from franchises.js)
// Returns: { characters, grid_colors, difficulty, ... } used to build the game state

import { getFranchise } from "./franchises";

const ANILIST_URL = "https://graphql.anilist.co";

const QUERY = `
query ($page: Int, $start: FuzzyDateInt, $end: FuzzyDateInt) {
  Page(page: $page, perPage: 50) {
    pageInfo { lastPage }
    media(
      type: ANIME
      format_in: [TV, MOVIE]
      startDate_greater: $start
      startDate_lesser: $end
      sort: POPULARITY_DESC
    ) {
      title { romaji }
      startDate { year }
      characters(role: MAIN, sort: FAVOURITES_DESC, perPage: 5) {
        nodes {
          id
          name { full }
          image { large }
        }
      }
    }
  }
}
`;

// ── Single anime mode ──
// How deep into a series' cast the board may reach. AniList sorts characters
// by favourites, so "top N" means the N most popular.
export const CHARACTER_POOLS = {
  popular: { label: "Well-known", hint: "Top 50 most popular", top: 50 },
  broad: { label: "Broad", hint: "Top 150", top: 150 },
  any: { label: "Anyone", hint: "Every character, even extras", top: null },
};
export const DEFAULT_POOL = "broad";

const PER_PAGE = 25; // AniList's maximum for a character list
// AniList allows ~30 requests a minute and counts every page in a batched
// request separately, so keep batches small.
const MAX_PAGES_PER_REQUEST = 12; // "Well-known" / "Broad": first pages per request
const ANY_SAMPLE_PAGES = 8; // "Anyone": random pages sampled (~200 characters)

// One request fetching several (anime, page) pairs of a character list.
function charactersQuery(pages) {
  const parts = pages.map(
    ({ mediaId, page }, i) => `
  r${i}: Media(id: ${Number(mediaId)}) {
    title { romaji }
    startDate { year }
    characters(page: ${Number(page)}, perPage: ${PER_PAGE}, sort: [FAVOURITES_DESC]) {
      pageInfo { lastPage }
      nodes { id name { full } image { large } favourites }
    }
  }`
  );
  return `query {${parts.join("")}\n}`;
}

async function fetchCharacterPages(pages) {
  return anilist({ query: charactersQuery(pages) });
}

// Adds every usable character in a response to `byId` (first entry wins when
// a character appears in several seasons).
function collectCharacters(data, byId) {
  for (const media of Object.values(data)) {
    if (!media) continue;
    for (const char of media.characters.nodes) {
      if (!char.image?.large || char.image.large.includes("default")) continue;
      if (byId.has(char.id)) continue;
      byId.set(char.id, {
        anilist_id: char.id,
        name: char.name.full,
        image_url: char.image.large,
        anime_title: media.title.romaji,
        anime_year: media.startDate.year,
        favourites: char.favourites ?? 0,
      });
    }
  }
}

// Returns the characters a single-anime board is drawn from.
async function franchiseCharacters(franchise, poolKey) {
  const pool = CHARACTER_POOLS[poolKey] ?? CHARACTER_POOLS[DEFAULT_POOL];
  const ids = franchise.ids;
  const byId = new Map();

  if (pool.top) {
    // The first pages of each entry, up to `top` characters per entry.
    const perMedia = Math.max(
      1,
      Math.min(Math.ceil(pool.top / PER_PAGE), Math.floor(MAX_PAGES_PER_REQUEST / ids.length))
    );
    const pages = ids.flatMap((mediaId) =>
      Array.from({ length: perMedia }, (_, i) => ({ mediaId, page: i + 1 }))
    );
    collectCharacters(await fetchCharacterPages(pages), byId);
    return [...byId.values()].sort((a, b) => b.favourites - a.favourites).slice(0, pool.top);
  }

  // "Anyone": learn how many pages each entry has, then sample random pages
  // from the whole list so obscure characters are as likely as famous ones.
  const first = await fetchCharacterPages(ids.map((mediaId) => ({ mediaId, page: 1 })));
  collectCharacters(first, byId);
  const candidates = [];
  ids.forEach((mediaId, i) => {
    const lastPage = first[`r${i}`]?.characters.pageInfo.lastPage ?? 1;
    for (let page = 2; page <= lastPage; page++) candidates.push({ mediaId, page });
  });
  const picked = shuffle(candidates).slice(0, ANY_SAMPLE_PAGES);
  if (picked.length) collectCharacters(await fetchCharacterPages(picked), byId);
  return [...byId.values()];
}

// Each difficulty defines maxPageFraction: caps the eligible popularity-rank
// pool as a fraction of lastPage (e.g. 0.2 = only the most popular 20% of
// anime in that period are eligible to be sampled from at all).
// Since lastPage itself already grows with the size of the selected year
// range, this fraction alone keeps "well-known density" roughly constant
// regardless of period length — no separate per-year scaling needed.
const DIFFICULTY_SETTINGS = {
  casual:   { maxPageFraction: 0.01 },
  normal:   { maxPageFraction: 0.03 },
  hardcore: { maxPageFraction: 1.00 },
  franchise: { isFranchise: true },
};

const MAX_PAGES_TO_FETCH = 12; // safety cap so we never hammer the API too hard

// 9 blue, 8 red, 7 neutral, 1 assassin, in random positions. (createGameState
// swaps blue/red when red starts, so the starting team always has 9.)
export function boardColors() {
  return shuffle([
    ...Array(9).fill("blue"),
    ...Array(8).fill("red"),
    ...Array(7).fill("white"),
    "black",
  ]);
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Called with the number of seconds we have to wait when AniList rate-limits
// us, so the UI can say so. Set for the duration of one generateGame call.
let onRateLimitWait = null;

// POST a GraphQL query to AniList. If AniList says we're going too fast
// (HTTP 429), wait as long as it asks (Retry-After) and try again.
async function anilist(body, retries = 3) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(ANILIST_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 429 && attempt < retries) {
      const wait = Math.min(Number(res.headers.get("Retry-After")) || 5, 65);
      for (let left = wait; left > 0; left--) {
        onRateLimitWait?.(left);
        await sleep(1000);
      }
      onRateLimitWait?.(0);
      await sleep(250);
      continue;
    }
    if (res.status === 429) {
      throw new Error("AniList is busy right now (too many requests). Wait a minute and try again.");
    }
    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0].message);
    return json.data;
  }
}

async function fetchPage(page, start, end) {
  const data = await anilist({ query: QUERY, variables: { page, start, end } });
  return data.Page;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function generateGame(
  yearStart,
  yearEnd,
  difficulty = "normal",
  franchiseId = null,
  characterPool = DEFAULT_POOL,
  { onWait } = {}
) {
  onRateLimitWait = onWait ?? null;
  try {
    return await buildGame(yearStart, yearEnd, difficulty, franchiseId, characterPool);
  } finally {
    onRateLimitWait = null;
  }
}

async function buildGame(yearStart, yearEnd, difficulty, franchiseId, characterPool) {

  const settings = DIFFICULTY_SETTINGS[difficulty] ?? DIFFICULTY_SETTINGS.normal;
  const characters = [];
  const seen = new Set();

  let franchise = null;

  if (settings.isFranchise) {
    // --- SINGLE ANIME MODE ---
    franchise = getFranchise(franchiseId);
    if (!franchise) throw new Error("Pick an anime first.");

    for (const { favourites, ...c } of await franchiseCharacters(franchise, characterPool)) {
      seen.add(c.anilist_id);
      characters.push(c);
    }
  } else {
    const start = yearStart * 10000 + 101;   // ex: 19800101
    const end   = yearEnd   * 10000 + 1231;  // ex: 19871231

    // 1. First request to find out how many pages exist for this period
    const first = await fetchPage(1, start, end);
    const lastPage = first.pageInfo.lastPage;

    // 2. Cap the eligible popularity-rank pool based on difficulty.
    //    This already scales with year span since lastPage does too.
    const eligiblePages = Math.max(1, Math.round(lastPage * settings.maxPageFraction));

    // 3. Sample from the whole eligible pool, capped only for API safety
    const pagesWanted = Math.min(MAX_PAGES_TO_FETCH, eligiblePages);

    // 4. Draw pages randomly from the eligible (capped) pool only
    const eligiblePageNumbers = [...Array(eligiblePages).keys()].map((i) => i + 1);
    const allPages = shuffle(eligiblePageNumbers);
    const pagesToFetch = allPages.slice(0, pagesWanted);

    // 5. Collect characters


    function addFromPage(data) {
      for (const media of data.media) {
        for (const char of media.characters.nodes) {
          if (!char.image?.large || char.image.large.includes("default")) continue;
          if (seen.has(char.id)) continue;
          seen.add(char.id);
          characters.push({
            anilist_id: char.id,
            name: char.name.full,
            image_url: char.image.large,
            anime_title: media.title.romaji,
            anime_year: media.startDate.year,
          });
        }
      }
    }

    // Reuse page 1 results if it's among the pages we want (saves a request)
    if (pagesToFetch.includes(1)) {
      addFromPage(first);
    }

    for (const page of pagesToFetch.filter((p) => p !== 1)) {
      await sleep(400);
      const data = await fetchPage(page, start, end);
      addFromPage(data);
    }
  }
  if (characters.length < 25) {
    throw new Error(
      franchise
        ? `Not enough characters found for ${franchise.name} (${characters.length} found, 25 needed). Try another anime.`
        : `Not enough characters from that period of time (${characters.length} found, 25 needed). Try a wider year range or a higher difficulty.`
    );
  }

  // 6. Shuffle and take 25
  const selected = shuffle(characters).slice(0, 25);

  // 7. Generate colors: 9 blue, 8 red, 7 white, 1 black
  const colors = boardColors();

  return {
    year_start:  franchise ? null : yearStart,
    year_end:    franchise ? null : yearEnd,
    difficulty,
    franchise:   franchise?.name ?? null,
    characters:  selected,
    grid_colors: colors,
  };
}

