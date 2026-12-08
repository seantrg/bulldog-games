// Builds the Bulldog Games catalog from the Ultimate Game Stash collection.
// Sources:
//   - game titles / cover art index: https://ugswebhub.com (games-titles.js, game-card-media.js)
//   - playable single-file games:     https://github.com/bubbls/ugs-singlefile (UGS-Files/)
// Run: npm run build:games

import { writeFile, mkdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const OUT = join(ROOT, "public", "data", "games.json");
const CDN = "https://cdn.jsdelivr.net/gh/bubbls/ugs-singlefile@main/UGS-Files/";
const TITLES_URL = "https://ugswebhub.com/games-titles.js";
const MEDIA_URL = "https://ugswebhub.com/game-card-media.js";
const TREE_URL =
  "https://api.github.com/repos/bubbls/ugs-singlefile/git/trees/main?recursive=1";

async function getText(url) {
  const res = await fetch(url, {
    headers: { "user-agent": "bulldog-games-catalog-builder" },
  });
  if (!res.ok) throw new Error(`${res.status} fetching ${url}`);
  return res.text();
}

function loadWindowScript(source, name) {
  const context = { window: {} };
  vm.runInNewContext(source, context, { filename: name });
  return context.window;
}

// Ordered rules: the first match wins.
const CATEGORY_RULES = [
  ["Horror", /\b(fnaf|five nights|freddy|horror|scary|granny|slender|backrooms|baldi|poppy|chucky|siren head|eyes|exe|creepy|zombie|undead|dead)\b/i],
  ["Racing", /\b(racing|race|racer|drift|kart(ing)?|moto|cross|traffic|stunt|bike|bmx|rally|hill climb|speed|driver|driving|truck|car|derby)\b/i],
  ["Sports", /\b(soccer|football(s)?|basket(ball)?|baseball|tennis|golf|hockey|boxing|ufc|wwe|wrestling|volleyball|cricket|rugby|bowl(ing)?|pool|billiard|ping pong|fifa|nba|nfl|madden|slam|dunk)\b/i],
  ["Puzzle", /\b(2048|puzzle|mahjong|sudoku|tetris|match|candy|bubble|sort|diverge|slice|block|brain|word|wordle|crossword|solitaire|chess|checkers|connect|tile|merge|spot|find)\b/i],
  ["Shooter", /\b(shoot|shooter|sniper|gun|guns|cs ?go|counter|strike|doom|halo|combat|war|army|battle|tank|fortnite|krunker|shell|fps|battlefield|call of duty)\b/i],
  ["Fighting", /\b(fight|fighter|kombat|smash|brawl|punch|mortal|street fighter|tekken|duel)\b/i],
  ["Sandbox", /\b(minecraft|eaglercraft|craft|sandbox|terraria|build|tycoon|simulator|sim|idle|clicker|factory|city|farm|life)\b/i],
  ["Adventure", /\b(adventure|mario|zelda|pokemon|sonic|platform|jump|run|escape|dungeon|rpg|quest|island|journey|knight|ninja)\b/i],
  ["Arcade", /\b(arcade|classic|retro|pinball|snake|breakout|asteroids|pac ?man|galaga|space invaders)\b/i],
];

function classify(title) {
  for (const [name, re] of CATEGORY_RULES) if (re.test(title)) return name;
  return "Arcade";
}

/** Ends in census suffixes such as "(USA)" or regions. */
const REGION = /\((usa|europe|japan|world|en[^)]*)\)/gi;

const cleanTitle = (title) =>
  title
    .replace(REGION, "")
    .replace(/\s+/g, " ")
    .replace(/[\s-]+$/g, "")
    .trim();

const availableFiles = new Set(
  JSON.parse(await getText(TREE_URL)).tree
    .filter((entry) => entry.type === "blob" && entry.path.startsWith("UGS-Files/"))
    .map((entry) => entry.path.slice("UGS-Files/".length)),
);

const titles = loadWindowScript(await getText(TITLES_URL), "games-titles.js").gameTitleMap;
const media = loadWindowScript(await getText(MEDIA_URL), "game-card-media.js").gameCardMediaMap;

let featuredTitles = [];
const featuredPath = join(HERE, "featured.json");
if (existsSync(featuredPath)) {
  featuredTitles = JSON.parse(await readFile(featuredPath, "utf8"));
}

const seen = new Set();
const games = [];

for (const [path, rawTitle] of Object.entries(titles)) {
  const file = path.replace(/^games\//, "");
  if (!availableFiles.has(file)) continue;

  const title = cleanTitle(rawTitle || file.replace(/\.html?$/i, ""));
  if (!title) continue;
  const key = title.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);

  const id = file.replace(/\.html?$/i, "");
  const cover = media[path];
  games.push({
    id,
    file,
    title,
    category: classify(title),
    // Served by our own server: the CDNs return HTML as text/plain, which browsers won't run.
    url: `/game/${encodeURIComponent(id)}`,
    remote: CDN + encodeURIComponent(file),
    cover: /^https?:\/\//.test(cover || "") ? cover : null,
    featured: featuredTitles.some((t) => t.toLowerCase() === title.toLowerCase()),
  });
}

games.sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));

const categories = [...new Set(games.map((g) => g.category))].sort();
const payload = {
  source: "Ultimate Game Stash",
  generator: "npm run build:games",
  count: games.length,
  categories,
  games,
};

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(payload), "utf8");

const missingCovers = games.filter((g) => !g.cover).length;
console.log(
  `Wrote ${games.length} games (${categories.length} categories, ${missingCovers} without cover art) to ${OUT}`,
);
console.log("Featured:", games.filter((g) => g.featured).map((g) => g.title).join(", ") || "none");
console.log("Categories:", categories.join(", "));
