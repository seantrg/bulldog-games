import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createBareServer } from "@tomphttp/bare-server-node";
import { GAME_COUNT, loadGame } from "./lib/game-proxy.mjs";
import { ensureProxyAssets } from "./scripts/copy-proxy-assets.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "public");
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const BARE_PATH = "/api/bare/";

// Bare is Scramjet's plain-HTTP transport: no WebSocket tunnel, which is what
// makes it work on request/response hosts such as Vercel.
const bare = createBareServer(BARE_PATH, {
  logErrors: false,
  connectionLimiter: {
    maxConnectionsPerIP: 500,
    windowDuration: 60,
    blockDuration: 10,
  },
});

if (await ensureProxyAssets()) {
  console.log("Staged Scramjet + Bare browser assets in public/");
}

const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.get("/healthz", (_req, res) => {
  res.json({ ok: true, service: "bulldog-games", games: GAME_COUNT });
});

app.get("/game/:id", async (req, res) => {
  try {
    const html = await loadGame(req.params.id);
    if (!html) {
      res.status(404).type("text/plain").send("That game is not in the stash.");
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(html);
  } catch (error) {
    console.error(`Failed to load game ${req.params.id}:`, error.message);
    res.status(502).type("text/plain").send("The game file could not be loaded. Try again.");
  }
});

// Bare endpoint. Keep the full req.url: the server strips its own prefix.
app.use((req, res, next) => {
  if (req.url.startsWith(BARE_PATH)) {
    bare.routeRequest(req, res);
    return;
  }
  next();
});

// Scramjet runtime files are staged into public/ by scripts/copy-proxy-assets.mjs,
// so the same static output works here and on Vercel.
app.use(
  express.static(PUBLIC, {
    extensions: ["html"],
    setHeaders(res, filePath) {
      if (filePath.endsWith("sw.js")) {
        res.setHeader("Service-Worker-Allowed", "/");
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  }),
);

app.use((req, res) => {
  if (req.accepts("html")) {
    res.status(404).sendFile(path.join(PUBLIC, "404.html"));
    return;
  }
  res.status(404).json({ error: "Not found" });
});

const server = http.createServer(app);

server.on("upgrade", (req, socket, head) => {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  if (pathname.startsWith(BARE_PATH)) {
    bare.routeUpgrade(req, socket, head);
    return;
  }
  socket.end();
});

server.on("clientError", (error, socket) => {
  if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
});

server.listen(PORT, HOST, () => {
  console.log(`Bulldog Games running at http://${HOST}:${PORT}`);
  console.log(`Scramjet Bare endpoint listening on ${BARE_PATH}`);
});
