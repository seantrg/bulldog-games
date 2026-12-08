// Builds the Bulldog Games catalog from two free community collections:
//   - Ultimate Game Stash: titles/cover art from https://ugswebhub.com,
//     playable files from https://github.com/bubbls/ugs-singlefile (UGS-Files/)
//   - GN-Math: catalog from https://gn-math.dev/games.html (window.__gnSearchZones),
//     files from https://github.com/gn-math/html, covers from https://github.com/gn-math/covers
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
const RAW = "https://raw.githubusercontent.com/bubbls/ugs-singlefile/main/UGS-Files/";
const TITLES_URL = "https://ugswebhub.com/games-titles.js";
const MEDIA_URL = "https://ugswebhub.com/game-card-media.js";
const TREE_URL =
  "https://api.github.com/repos/bubbls/ugs-singlefile/git/trees/main?recursive=1";

const GN_PAGE = "https://gn-math.dev/games.html";
const GN_TREE_URL = "https://api.github.com/repos/gn-math/html/git/trees/main?recursive=1";
const GN_COVERS_TREE = "https://api.github.com/repos/gn-math/covers/git/trees/main?recursive=1";
const GN_CDN = "https://cdn.jsdelivr.net/gh/gn-math/html@main/";
const GN_RAW = "https://raw.githubusercontent.com/gn-math/html/main/";
const GN_COVERS = "https://cdn.jsdelivr.net/gh/gn-math/covers@main/";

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

/** Reads the JSON array assigned to window.__gnSearchZones in gn-math's games page. */
function readZones(html) {
  const marker = "window.__gnSearchZones=";
  const markerAt = html.indexOf(marker);
  if (markerAt === -1) throw new Error("gn-math catalog marker not found");
  const from = markerAt + marker.length;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = from; i < html.length; i += 1) {
    const char = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "[") depth += 1;
    else if (char === "]") {
      depth -= 1;
      if (depth === 0) return JSON.parse(html.slice(from, i + 1));
    }
  }
  throw new Error("gn-math catalog array did not close");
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
    raw: RAW + encodeURIComponent(file),
    source: "Ultimate Game Stash",
    cover: /^https?:\/\//.test(cover || "") ? cover : null,
    featured: featuredTitles.some((t) => t.toLowerCase() === title.toLowerCase()),
  });
}

// GN-Math: their catalog page embeds the name/id/file/cover index. Files live in
// a flat html repo, covers are numbered PNGs, and every file is a standalone page.
const gnTree = JSON.parse(await getText(GN_TREE_URL)).tree;
const gnFiles = new Set(gnTree.filter((entry) => entry.type === "blob").map((entry) => entry.path));
const gnCoverIds = new Set(
  JSON.parse(await getText(GN_COVERS_TREE))
    .tree.filter((entry) => entry.type === "blob")
    .map((entry) => entry.path.replace(/\.png$/i, "")),
);
const gnZones = readZones(await getText(GN_PAGE));

for (const zone of gnZones) {
  if (typeof zone?.url !== "string" || !zone.url.includes("{HTML_URL}")) continue;
  const file = zone.url.split("/").pop();
  if (!file || !gnFiles.has(file)) continue;

  const rawName = String(zone.name || "").trim();
  // The catalog also carries placeholders such as "[!] COMMENTS" and "-3".
  if (!rawName || rawName.startsWith("[!]") || rawName.replace(/[^a-z0-9]/gi, "").length < 2) {
    continue;
  }

  const title = cleanTitle(rawName);
  if (!title) continue;
  const key = title.toLowerCase();
  if (seen.has(key)) continue;
  seen.add(key);

  const id = `gn-${zone.id}`;
  games.push({
    id,
    file,
    title,
    category: classify(title),
    url: `/game/${encodeURIComponent(id)}`,
    remote: GN_CDN + encodeURIComponent(file),
    raw: GN_RAW + encodeURIComponent(file),
    source: "GN-Math",
    author: typeof zone.author === "string" ? zone.author : null,
    cover: gnCoverIds.has(String(zone.id)) ? `${GN_COVERS}${zone.id}.png` : null,
    featured: featuredTitles.some((t) => t.toLowerCase() === title.toLowerCase()),
  });
}

games.sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));

const categories = [...new Set(games.map((g) => g.category))].sort();
const payload = {
  sources: ["Ultimate Game Stash", "GN-Math"],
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
