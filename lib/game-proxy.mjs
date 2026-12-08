// Shared game loader for the Express server and the Vercel function.
// Each catalog entry records its `raw` file URL and its `remote` CDN URL.
// GitHub serves HTML as text/plain, so we fetch it and hand back real HTML,
// injecting a <base> pointing at the game's own CDN directory when it has none.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

function readCatalog() {
  const candidates = [
    path.join(HERE, "..", "public", "data", "games.json"),
    path.join(process.cwd(), "public", "data", "games.json"),
  ];
  for (const candidate of candidates) {
    try {
      return JSON.parse(readFileSync(candidate, "utf8"));
    } catch {
      // try the next location
    }
  }
  throw new Error("games.json not found next to the app or in the working directory");
}

const CATALOG = readCatalog();

export const GAME_COUNT = CATALOG.count;
export const GAMES = CATALOG.games;

const GAMES_BY_ID = new Map(CATALOG.games.map((game) => [game.id, game]));
const GAME_CACHE_LIMIT = 400;

const cache = new Map();

export async function loadGame(id) {
  const cached = cache.get(id);
  if (cached) return cached;

  const game = GAMES_BY_ID.get(id);
  if (!game || !game.raw) return null;

  const upstream = await fetch(game.raw, {
    headers: { "user-agent": "bulldog-games" },
  });
  if (!upstream.ok) throw new Error(`Upstream returned ${upstream.status}`);

  let html = await upstream.text();
  if (!/<base\s/i.test(html)) {
    const base = new URL(".", game.remote).href;
    html = html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}<base href="${base}">`);
  }

  cache.set(id, html);
  if (cache.size > GAME_CACHE_LIMIT) {
    cache.delete(cache.keys().next().value);
  }
  return html;
}
