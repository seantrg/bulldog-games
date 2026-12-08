// Shared helpers for every page of Bulldog Games.

export const CATEGORY_COLORS = {
  Arcade: "#a855f7",
  Adventure: "#22d3ee",
  Fighting: "#fb7185",
  Horror: "#ef4444",
  Puzzle: "#38bdf8",
  Racing: "#f59e0b",
  Sandbox: "#34d399",
  Shooter: "#f472b6",
  Sports: "#84cc16",
};

const RECENT_KEY = "bulldog.recent.v1";
const FAVS_KEY = "bulldog.favorites.v1";
const RECENT_LIMIT = 12;

export const categoryColor = (category) => CATEGORY_COLORS[category] || "#a855f7";

export function gameHref(game) {
  return `/play.html?g=${encodeURIComponent(game.id)}`;
}

export const playHref = gameHref;

/* ---------------------------------------------------------------- storage */

function readIds(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeIds(key, ids) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* storage may be unavailable */
  }
}

export const getRecentIds = () => readIds(RECENT_KEY).filter((id) => typeof id === "string");

export function addRecent(id) {
  const next = [id, ...getRecentIds().filter((entry) => entry !== id)].slice(0, RECENT_LIMIT);
  writeIds(RECENT_KEY, next);
}

export const getFavoriteIds = () => readIds(FAVS_KEY).filter((id) => typeof id === "string");

export const isFavorite = (id) => getFavoriteIds().includes(id);

export function toggleFavorite(id) {
  const ids = getFavoriteIds();
  const exists = ids.includes(id);
  writeIds(FAVS_KEY, exists ? ids.filter((entry) => entry !== id) : [id, ...ids]);
  return !exists;
}

/* ---------------------------------------------------------------- catalog */

let catalogPromise;

export function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch("/data/games.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Catalog failed to load (${res.status})`);
        return res.json();
      })
      .then((data) => {
        const byId = new Map(data.games.map((game) => [game.id, game]));
        return { ...data, byId };
      });
  }
  return catalogPromise;
}

/* ---------------------------------------------------------------- markup */

export function initialsFor(title) {
  const words = title.replace(/[^\p{L}\p{N} ]+/gu, " ").trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function mediaMarkup(game) {
  const color = categoryColor(game.category);
  const fallback = `
    <div class="card-fallback" style="--cat-soft:${color}66">
      <span class="fallback-initials">${initialsFor(game.title)}</span>
      <span class="fallback-label">UGS</span>
    </div>`;
  const image = game.cover
    ? `<img src="${game.cover}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : "";
  return { color, image, fallback };
}

export function createGameCard(game, { category = true } = {}) {
  const { color, image, fallback } = mediaMarkup(game);
  const card = document.createElement("a");
  card.className = "game-card";
  card.href = gameHref(game);
  card.setAttribute("aria-label", `Play ${game.title}`);
  if (!game.cover) card.classList.add("is-fallback");
  card.innerHTML = `
    <div class="card-media" style="--cat:${color}">
      ${image}
      ${fallback}
      ${category ? `<span class="card-category" style="--cat:${color}">${game.category}</span>` : ""}
      <div class="card-hover-play"><span class="play-pill">▶ Play</span></div>
    </div>
    <div class="card-body">
      <h3 class="card-title">${escapeHtml(game.title)}</h3>
      <svg class="card-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
    </div>`;
  const img = card.querySelector("img");
  if (img) img.addEventListener("error", () => card.classList.add("is-fallback"), { once: true });
  return card;
}

export function createFeatureCard(game) {
  const { color, image, fallback } = mediaMarkup(game);
  const card = document.createElement("a");
  card.className = "feature-card";
  card.href = gameHref(game);
  card.setAttribute("aria-label", `Play ${game.title}`);
  if (!game.cover) card.classList.add("is-fallback");
  card.innerHTML = `
    <div class="feature-media" style="--cat:${color}">
      ${image}
      ${fallback}
      <span class="feature-play">▶ Play</span>
    </div>
    <div class="feature-body">
      <h3>${escapeHtml(game.title)}</h3>
      <div class="feature-meta">
        <span style="color:${color}">${game.category}</span>
        <span>·</span>
        <span>${escapeHtml(game.source || "Ultimate Game Stash")}</span>
      </div>
    </div>`;
  const img = card.querySelector("img");
  if (img) img.addEventListener("error", () => card.classList.add("is-fallback"), { once: true });
  return card;
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

/* ---------------------------------------------------------------- chrome */

export function toast(message) {
  let node = document.querySelector(".toast");
  if (!node) {
    node = document.createElement("div");
    node.className = "toast";
    node.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg><span></span>`;
    document.body.appendChild(node);
  }
  node.querySelector("span").textContent = message;
  node.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => node.classList.remove("show"), 2400);
}

/** Opens the current page inside an about:blank window so the tab looks blank. */
export function openCloaked() {
  const win = window.open("about:blank", "_blank");
  if (!win || !win.document) {
    toast("Allow pop-ups to use the cloak");
    return;
  }
  const target = location.href.replace(/"/g, "&quot;");
  const doc = win.document;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>New Tab</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style>
</head><body><iframe src="${target}"></iframe></body></html>`);
  doc.close();
}

export function wireHeader(catalog) {
  const headerSearch = document.querySelector("[data-header-search]");
  if (headerSearch) {
    headerSearch.addEventListener("submit", (event) => {
      event.preventDefault();
      const q = headerSearch.querySelector("input").value.trim();
      location.href = q ? `/?q=${encodeURIComponent(q)}` : "/";
    });
  }

  document.querySelectorAll("[data-cloak]").forEach((trigger) => {
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      openCloaked();
    });
  });

  const random = document.querySelector("[data-random]");
  if (random && catalog) {
    random.addEventListener("click", () => {
      const pool = catalog.games;
      const game = pool[Math.floor(Math.random() * pool.length)];
      if (game) location.href = gameHref(game);
    });
  }
}

/* ---------------------------------------------------------------- misc */

export function debounce(fn, delay = 160) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value);
}
