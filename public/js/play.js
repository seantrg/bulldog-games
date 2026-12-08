import {
  addRecent,
  createGameCard,
  formatNumber,
  isFavorite,
  loadCatalog,
  shuffle,
  toast,
  toggleFavorite,
  wireHeader,
} from "./games.js";

const params = new URLSearchParams(location.search);
const gameId = params.get("g");

const els = {
  title: document.querySelector("[data-play-title]"),
  subCategory: document.querySelector("[data-play-category]"),
  subCount: document.querySelector("[data-play-stash]"),
  frame: document.querySelector("[data-play-frame]"),
  loader: document.querySelector("[data-loader]"),
  loaderTitle: document.querySelector("[data-loader-title]"),
  loaderTip: document.querySelector("[data-loader-tip]"),
  stage: document.querySelector("[data-stage]"),
  favorite: document.querySelector("[data-favorite]"),
  favLabel: document.querySelector("[data-fav-label]"),
  fullscreen: document.querySelector("[data-fullscreen]"),
  newTab: document.querySelector("[data-new-tab]"),
  copy: document.querySelector("[data-copy]"),
  related: document.querySelector("[data-related]"),
  relatedSection: document.querySelector("[data-related-section]"),
  source: document.querySelector("[data-source-link]"),
};

let game;
let catalog;

function showMissing() {
  document.title = "Game not found · Bulldog Games";
  els.title.textContent = "Game not found";
  els.subCategory.textContent = "Unknown";
  els.stage.innerHTML = `
    <div class="empty-state show" style="margin:auto;max-width:520px;border:0;background:none">
      <span class="empty-emoji">🐾</span>
      <h3>That game slipped the leash</h3>
      <p>We couldn't find it in the stash. Try the library, or grab a random pick.</p>
      <a class="btn btn-primary" href="/">Back to the library</a>
    </div>`;
  els.loader.remove();
}

function mountGame() {
  document.title = `${game.title} · Bulldog Games`;
  els.title.textContent = game.title;
  els.subCategory.textContent = game.category;
  els.subCount.textContent = `${formatNumber(catalog.count)} games in the stash`;
  els.loaderTitle.textContent = `Loading ${game.title}`;
  els.source.href = game.url;

  els.frame.addEventListener("load", () => {
    els.loader.classList.add("is-hidden");
  });

  setTimeout(() => {
    if (!els.loader.classList.contains("is-hidden")) {
      els.loaderTip.innerHTML = `Taking a while? <a href="${game.url}" target="_blank" rel="noopener">Open it in a new tab</a> — some games load slowly the first time.`;
      els.loaderTip.hidden = false;
    }
  }, 7000);

  els.frame.src = game.url;
  addRecent(game.id);

  if (els.favorite) {
    const update = () => {
      const on = isFavorite(game.id);
      els.favorite.classList.toggle("is-on", on);
      els.favorite.setAttribute("aria-pressed", String(on));
      els.favorite.setAttribute("aria-label", on ? "Remove from your stash" : "Save to your stash");
      if (els.favLabel) els.favLabel.textContent = on ? "Saved" : "Save";
    };
    update();
    els.favorite.addEventListener("click", () => {
      const on = toggleFavorite(game.id);
      update();
      toast(on ? "Saved to your stash" : "Removed from your stash");
    });
  }

  els.fullscreen?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await els.stage.requestFullscreen();
    } catch {
      toast("Fullscreen isn't available here");
    }
  });

  els.newTab?.addEventListener("click", () => {
    window.open(game.url, "_blank", "noopener");
  });

  els.copy?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast("Link copied");
    } catch {
      toast("Couldn't copy the link");
    }
  });
}

function renderRelated() {
  const pool = shuffle(
    catalog.games.filter((entry) => entry.category === game.category && entry.id !== game.id),
  ).slice(0, 10);

  if (!pool.length) {
    els.relatedSection.hidden = true;
    return;
  }
  els.related.replaceChildren(...pool.map((entry) => createGameCard(entry, { category: false })));
}

async function boot() {
  catalog = await loadCatalog();
  wireHeader(catalog);

  game = gameId ? catalog.byId.get(gameId) : null;
  if (!game) {
    if (gameId) showMissing();
    else location.replace("/");
    return;
  }

  mountGame();
  renderRelated();
}

boot().catch((error) => {
  console.error(error);
  showMissing();
});
