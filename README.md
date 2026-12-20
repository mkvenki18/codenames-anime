# Codenames Anime

A browser-based, anime-themed twist on Codenames. Instead of word cards, players guess characters pulled live from [AniList](https://anilist.co), based on a chosen year range. One team plays Blue, one plays Red, and a Spymaster from either side can see which characters belong to which team.

🔗 **Play it here:** https://mkvenki18.github.io/codenames-anime/

## How it works

- Pick a **username**, then **create a lobby** (you get a 5-character code) or **join** one with a code / invite link.
- In the lobby, everyone picks **Blue** or **Red**. Each team gets exactly one **Spymaster** seat; everyone else on the team is an operative.
- Once both teams have a spymaster and at least one operative, anyone can press **Start game**, choose a year range and difficulty, and the app builds a 5×5 grid of 25 characters from [AniList](https://anilist.co). The starting team (random) gets 9 cards, the other 8, plus 7 neutral and 1 assassin.
- On your team's turn the spymaster types a **clue and a number**. Operatives can then guess up to number + 1 cards (0 or ∞ = unlimited). Only the active team's operatives can click cards. Hitting a neutral or opposing card ends the turn, and the assassin loses the game.
- **Right-click** a card to mark it (your name shows on it) without revealing it. Right-click again to remove the mark.
- When a team wins, the full board is shown and anyone can press **Back to lobby** to set up the next round with the same players.

## Tech stack

- **React + Vite** — front end
- **Supabase** — `codenames_lobbies` (lobby + game state) and `codenames_players` (who is in which seat), synced live via Postgres changes; presence shows who is online
- **AniList GraphQL API** — source of anime/character data
- **GitHub Pages** — hosting

## Local setup

```bash
npm install
```

Create a `.env` file in the project root:

```
VITE_PUBLIC_SUPABASE_URL=your-supabase-url
VITE_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

(Copy [`.env.example`](.env.example) to `.env` to start.) Create the tables by running [`supabase/lobbies.sql`](supabase/lobbies.sql) in the Supabase SQL editor; it is safe to re-run.

Then run:

```bash
npm run dev
```

## Deploying

```bash
npm run deploy
```

This builds the app and pushes the `dist/` folder to the `gh-pages` branch.

## Known limitations

- Even in casual mode that only considers the top 1% well known anime, the game is pretty difficult.
- I added a DBZ mode which is more playable.
- Rules are enforced in the browser, not on the server, and every client receives the card colors. Fine for friends, not cheat-proof.
- Each browser tab is its own player (handy for testing). Reloading a tab keeps your seat.
- Feel free to fork the project and add stuff.