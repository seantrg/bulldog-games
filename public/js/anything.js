// Anything browser — a Scramjet web proxy running through the Bare transport.

import { loadCatalog, toast, wireHeader } from "./games.js";

const els = {
  form: document.querySelector("[data-proxy-form]"),
  input: document.querySelector("[data-proxy-input]"),
  addressForm: document.querySelector("[data-address-form]"),
  addressInput: document.querySelector("[data-address-input]"),
  stage: document.querySelector("[data-proxy-stage]"),
  frame: document.querySelector("[data-proxy-frame]"),
  start: document.querySelector("[data-proxy-start]"),
  status: document.querySelector("[data-proxy-status]"),
  statusText: document.querySelector("[data-proxy-status-text]"),
  error: document.querySelector("[data-proxy-error]"),
  errorText: document.querySelector("[data-proxy-error-text]"),
  back: document.querySelector("[data-proxy-back]"),
  forward: document.querySelector("[data-proxy-forward]"),
  reload: document.querySelector("[data-proxy-reload]"),
  home: document.querySelector("[data-proxy-home]"),
  open: document.querySelector("[data-proxy-open]"),
  statusBadge: document.querySelector("[data-proxy-state]"),
};

let controller = null;
let frame = null;
let booting = null;
let currentUrl = "";

function setStatus(message) {
  if (!els.status) return;
  els.status.classList.toggle("show", Boolean(message));
  if (message) els.statusText.textContent = message;
}

function showError(message) {
  els.error.classList.add("show");
  els.errorText.textContent = message;
}

function clearError() {
  els.error.classList.remove("show");
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    throw new Error("This browser doesn't support service workers, which Scramjet needs.");
  }
  if (!window.isSecureContext) {
    throw new Error("The browser needs a secure origin (https or localhost) to register its service worker.");
  }
  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true });
      // A reload may be needed the very first time; re-check shortly after ready.
      setTimeout(resolve, 1500);
    });
  }
  const worker = navigator.serviceWorker.controller || registration.active;
  if (!worker) throw new Error("The Scramjet service worker did not become active.");
  return worker;
}

async function bootProxy() {
  if (controller) return controller;
  if (booting) return booting;

  booting = (async () => {
    setStatus("Starting the proxy…");
    const serviceworker = await ensureServiceWorker();

    for (const src of ["/scram/scramjet.js", "/controller/controller.api.js", "/utils/scramjet-utils.js"]) {
      await loadScript(src);
    }

    const api = window.$scramjetController;
    if (!api?.Controller) throw new Error("Scramjet's controller didn't load.");

    const { default: BareClient } = await import("/baremod/index.mjs?v=1");
    const transport = new BareClient(new URL("/api/bare/", location.href));

    controller = new api.Controller({
      serviceworker,
      transport,
      config: {
        scramjetPath: "/scram/scramjet.js",
        wasmPath: "/scram/scramjet.wasm",
        injectPath: "/controller/controller.inject.js",
      },
    });

    await controller.wait();

    frame = controller.createFrame(els.frame);
    frame.element.addEventListener("load", () => {
      setStatus("");
      els.stage.classList.add("is-live");
      els.statusBadge.textContent = "live";
      syncAddressFromFrame();
    });

    // Keep the service worker warm so navigations keep routing (upstream idle-worker bug).
    setInterval(() => navigator.serviceWorker.controller?.postMessage("keepalive"), 15000);

    return controller;
  })();

  try {
    return await booting;
  } catch (error) {
    booting = null;
    controller = null;
    console.error(error);
    setStatus("");
    showError(error.message || "Scramjet failed to start.");
    throw error;
  }
}

function normalize(input) {
  const value = input.trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  const looksLikeUrl = /^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(value);
  if (looksLikeUrl) return `https://${value}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(value)}`;
}

async function navigate(rawInput) {
  const url = normalize(rawInput);
  if (!url) return;
  clearError();
  currentUrl = url;
  els.input.value = url;
  els.addressInput.value = url;
  els.input.blur();
  els.addressInput.blur();

  els.stage.classList.add("is-live");
  els.statusBadge.textContent = "loading";
  setStatus(`Routing ${new URL(url).hostname} through Scramjet…`);

  try {
    await bootProxy();
    frame.go(url);
  } catch {
    setStatus("");
    els.statusBadge.textContent = "offline";
  }
}

// Keep the address bar honest when links inside the proxied page are followed.
function syncAddressFromFrame() {
  try {
    const href = frame?.element?.contentWindow?.location?.href || "";
    const marker = href.indexOf("/~/sj/");
    if (marker === -1) return;
    const parts = href.slice(marker + "/~/sj/".length).split("/");
    const target = decodeURIComponent(parts.slice(2).join("/").split("?")[0]);
    if (/^https?:\/\//.test(target)) {
      currentUrl = target;
      els.addressInput.value = target;
      els.input.value = target;
    }
  } catch {
    /* the frame is still about:blank or cross-origin */
  }
}

function goHome() {
  els.stage.classList.remove("is-live");
  els.statusBadge.textContent = "ready";
  setStatus("");
  clearError();
  els.input.value = "";
  els.addressInput.value = "";
  els.input.focus();
}

function wire() {
  const submit = (event) => {
    event.preventDefault();
    const value = event.currentTarget === els.addressForm ? els.addressInput.value : els.input.value;
    navigate(value);
  };
  els.form?.addEventListener("submit", submit);
  els.addressForm?.addEventListener("submit", submit);

  els.back?.addEventListener("click", () => {
    try {
      frame?.back();
    } catch {
      toast("Nothing to go back to yet");
    }
  });
  els.forward?.addEventListener("click", () => {
    try {
      frame?.forward();
    } catch {
      toast("Nothing to go forward to yet");
    }
  });
  els.reload?.addEventListener("click", () => {
    try {
      frame?.reload();
    } catch {
      toast("Open a page first");
    }
  });
  els.home?.addEventListener("click", goHome);
  els.open?.addEventListener("click", () => {
    if (frame?.prefix) window.open(frame.prefix.startsWith("http") ? frame.prefix : location.origin + frame.prefix, "_blank", "noopener");
    else if (currentUrl) window.open(currentUrl, "_blank", "noopener");
  });

  document.querySelectorAll("[data-quick]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      navigate(link.dataset.quick);
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "l" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      els.addressInput.focus();
      els.addressInput.select();
    }
  });
}

async function boot() {
  wire();

  loadCatalog()
    .then((catalog) => wireHeader(catalog))
    .catch(() => wireHeader(null));

  const params = new URLSearchParams(location.search);
  const q = params.get("q");
  if (q) {
    els.input.value = q;
    els.addressInput.value = q;
    navigate(q);
  } else {
    els.input.focus({ preventScroll: true });
  }
}

boot();
