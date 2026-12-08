// Shared game loader for the Express server and the Vercel function.
// Ultimate Game Stash files are served by GitHub as text/plain, so we fetch them
// and hand back real HTML, injecting a <base> when the file has none.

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

const GAME_FILES = new Map(CATALOG.games.map((game) => [game.id, game.file]));
const GAME_SOURCE = "https://raw.githubusercontent.com/bubbls/ugs-singlefile/main/UGS-Files/";
const GAME_ASSETS = "https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile@main/UGS-Files/";
const GAME_CACHE_LIMIT = 400;

const cache = new Map();

export async function loadGame(id) {
  const cached = cache.get(id);
  if (cached) return cached;

  const file = GAME_FILES.get(id);
  if (!file) return null;

  const upstream = await fetch(GAME_SOURCE + encodeURIComponent(file), {
    headers: { "user-agent": "bulldog-games" },
  });
  if (!upstream.ok) throw new Error(`Upstream returned ${upstream.status}`);

  let html = await upstream.text();
  if (!/<base\s/i.test(html)) {
    html = html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}<base href="${GAME_ASSETS}">`);
  }

  cache.set(id, html);
  if (cache.size > GAME_CACHE_LIMIT) {
    cache.delete(cache.keys().next().value);
  }
  return html;
}
