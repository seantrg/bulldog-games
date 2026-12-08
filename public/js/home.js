import {
  createGameCard,
  createFeatureCard,
  debounce,
  formatNumber,
  getFavoriteIds,
  getRecentIds,
  loadCatalog,
  shuffle,
  wireHeader,
} from "./games.js";

const PAGE_SIZE = 30;

const state = {
  q: "",
  category: "All",
  sort: "az",
  shown: PAGE_SIZE,
  catalog: null,
  filtered: [],
  randomOrder: [],
};

const els = {
  heroSearchForm: document.querySelector("[data-hero-search]"),
  heroSearchInput: document.querySelector("[data-hero-search] input"),
  toolbarSearch: document.querySelector("[data-library-search]"),
  toolbarSearchInput: document.querySelector("[data-library-input]"),
  chips: document.querySelector("[data-chips]"),
  grid: document.querySelector("[data-grid]"),
  count: document.querySelector("[data-count]"),
  loadMore: document.querySelector("[data-load-more]"),
  loadMoreWrap: document.querySelector("[data-load-more-wrap]"),
  empty: document.querySelector("[data-empty]"),
  emptyQuery: document.querySelector("[data-empty-query]"),
  sort: document.querySelector("[data-sort]"),
  featured: document.querySelector("[data-featured]"),
  featuredRail: document.querySelector("[data-featured-rail]"),
  recentSection: document.querySelector("[data-recent-section]"),
  recentRail: document.querySelector("[data-recent-rail]"),
  favoritesSection: document.querySelector("[data-favorites-section]"),
  favoritesRail: document.querySelector("[data-favorites-rail]"),
  statGames: document.querySelector("[data-stat-games]"),
  statCategories: document.querySelector("[data-stat-categories]"),
  statFeatured: document.querySelector("[data-stat-featured]"),
  railPrev: document.querySelector("[data-featured-prev]"),
  railNext: document.querySelector("[data-featured-next]"),
  heroWeb: document.querySelector("[data-hero-web]"),
};

/* ------------------------------------------------------------- filtering */

function applyFilters({ resetPage = true } = {}) {
  const q = state.q.trim().toLowerCase();
  let list = state.catalog.games.filter((game) => {
    if (state.category !== "All" && game.category !== state.category) return false;
    if (q && !game.title.toLowerCase().includes(q)) return false;
    return true;
  });

  if (state.sort === "za") list = [...list].reverse();
  else if (state.sort === "random") {
    const order = new Map(state.randomOrder.map((id, index) => [id, index]));
    list = [...list].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }

  state.filtered = list;
  if (resetPage) state.shown = PAGE_SIZE;
  renderGrid();
  renderCount();
  syncUrl();
}

function renderGrid() {
  const slice = state.filtered.slice(0, state.shown);
  els.grid.replaceChildren(...slice.map((game) => createGameCard(game)));
  els.empty.classList.toggle("show", state.filtered.length === 0);
  if (state.filtered.length === 0) {
    els.emptyQuery.textContent = state.q
      ? `Nothing matched “${state.q}”. Try a different title, or head to the Anything browser.`
      : "Nothing in this category yet.";
  }
  els.loadMoreWrap.hidden = state.filtered.length <= state.shown;
}

function renderCount() {
  const total = state.filtered.length;
  const label = total === 1 ? "game" : "games";
  els.count.innerHTML =
    state.q || state.category !== "All"
      ? `<strong>${formatNumber(total)}</strong> ${label} found`
      : `<strong>${formatNumber(total)}</strong> ${label} in the stash`;
}

/* ------------------------------------------------------------- chips */

function renderChips() {
  const counts = new Map();
  for (const game of state.catalog.games) {
    counts.set(game.category, (counts.get(game.category) || 0) + 1);
  }
  const entries = [
    ["All", state.catalog.games.length],
    ...[...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])),
  ];

  els.chips.replaceChildren(
    ...entries.map(([name, count]) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.setAttribute("aria-pressed", String(state.category === name));
      chip.innerHTML = `${name}<span class="count">${formatNumber(count)}</span>`;
      chip.addEventListener("click", () => {
        state.category = name;
        els.chips.querySelectorAll(".chip").forEach((node) => {
          node.setAttribute("aria-pressed", String(node === chip));
        });
        applyFilters();
        document.getElementById("library")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return chip;
    }),
  );
}

/* ------------------------------------------------------------- rails */

function fillRail(container, games) {
  container.replaceChildren(...games.map((game) => createFeatureCard(game)));
}

function renderFeatured() {
  const featured = state.catalog.games.filter((game) => game.featured);
  const pool = featured.length ? featured : state.catalog.games.slice(0, 14);
  fillRail(els.featuredRail, pool);
  els.featured.hidden = pool.length === 0;
  if (els.statFeatured) els.statFeatured.textContent = formatNumber(pool.length);
}

function renderRecent() {
  const ids = getRecentIds();
  const games = ids.map((id) => state.catalog.byId.get(id)).filter(Boolean);
  els.recentSection.hidden = games.length === 0;
  if (games.length) fillRail(els.recentRail, games.slice(0, 10));
}

function renderFavorites() {
  const ids = getFavoriteIds();
  const games = ids.map((id) => state.catalog.byId.get(id)).filter(Boolean);
  els.favoritesSection.hidden = games.length === 0;
  if (games.length) fillRail(els.favoritesRail, games.slice(0, 10));
}

/* ------------------------------------------------------------- URL sync */

function readUrl() {
  const params = new URLSearchParams(location.search);
  state.q = params.get("q") || "";
  const cat = params.get("cat");
  if (cat && (cat === "All" || state.catalog.categories.includes(cat))) state.category = cat;
  const sort = params.get("sort");
  if (["az", "za", "random"].includes(sort)) state.sort = sort;
  els.heroSearchInput.value = state.q;
  els.toolbarSearchInput.value = state.q;
  els.toolbarSearch.classList.toggle("has-value", Boolean(state.q));
  if (els.sort) els.sort.value = state.sort;
}

function syncUrl() {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.category !== "All") params.set("cat", state.category);
  if (state.sort !== "az") params.set("sort", state.sort);
  const search = params.toString();
  history.replaceState(null, "", search ? `/?${search}` : "/");
}

/* ------------------------------------------------------------- events */

function wireEvents() {
  const onSearch = debounce((value) => {
    state.q = value;
    els.heroSearchInput.value = value;
    els.toolbarSearchInput.value = value;
    els.toolbarSearch.classList.toggle("has-value", Boolean(value));
    applyFilters();
  }, 130);

  els.heroSearchInput.addEventListener("input", (event) => onSearch(event.target.value));
  els.toolbarSearchInput.addEventListener("input", (event) => onSearch(event.target.value));

  els.heroSearchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    state.q = els.heroSearchInput.value;
    applyFilters();
    document.getElementById("library")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.querySelector("[data-clear-search]")?.addEventListener("click", () => {
    els.toolbarSearchInput.value = "";
    els.heroSearchInput.value = "";
    els.toolbarSearch.classList.remove("has-value");
    state.q = "";
    applyFilters();
    els.toolbarSearchInput.focus();
  });

  els.sort?.addEventListener("change", () => {
    state.sort = els.sort.value;
    if (state.sort === "random") state.randomOrder = shuffle(state.catalog.games).map((g) => g.id);
    applyFilters();
  });

  els.loadMore?.addEventListener("click", () => {
    state.shown += PAGE_SIZE;
    renderGrid();
  });

  els.railPrev?.addEventListener("click", () =>
    els.featuredRail.scrollBy({ left: -els.featuredRail.clientWidth * 0.8, behavior: "smooth" }),
  );
  els.railNext?.addEventListener("click", () =>
    els.featuredRail.scrollBy({ left: els.featuredRail.clientWidth * 0.8, behavior: "smooth" }),
  );

  document.addEventListener("keydown", (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    if (event.key === "/" && !typing) {
      event.preventDefault();
      els.heroSearchInput.focus();
      els.heroSearchInput.select();
    }
    if (event.key === "Escape" && document.activeElement === els.heroSearchInput) {
      els.heroSearchInput.blur();
    }
  });

  els.heroWeb?.addEventListener("click", (event) => {
    event.preventDefault();
    const q = els.heroSearchInput.value.trim();
    location.href = q ? `/anything.html?q=${encodeURIComponent(q)}` : "/anything.html";
  });
}

/* ------------------------------------------------------------- boot */

async function boot() {
  state.catalog = await loadCatalog();
  state.randomOrder = shuffle(state.catalog.games).map((g) => g.id);
  state.catalog.featuredCount = state.catalog.games.filter((g) => g.featured).length;

  document.querySelectorAll("[data-stat-games]").forEach((node) => {
    node.textContent = formatNumber(state.catalog.count);
  });
  document.querySelectorAll("[data-stat-categories]").forEach((node) => {
    node.textContent = formatNumber(state.catalog.categories.length);
  });

  readUrl();
  renderChips();
  renderFeatured();
  renderRecent();
  renderFavorites();
  wireEvents();
  wireHeader(state.catalog);
  applyFilters({ resetPage: true });
}

boot().catch((error) => {
  console.error(error);
  els.count.textContent = "The stash failed to load.";
  els.empty.classList.add("show");
});
