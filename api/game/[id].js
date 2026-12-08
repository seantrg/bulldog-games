// Vercel function: serves a game's HTML as text/html (GitHub serves it as text/plain).

import { loadGame } from "../../lib/game-proxy.mjs";

function gameId(req) {
  if (req.query?.id) return req.query.id;
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  return decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "");
}

function send(res, status, type, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", `${type}; charset=utf-8`);
  res.end(body);
}

export default async function handler(req, res) {
  const id = gameId(req);
  try {
    const html = await loadGame(id);
    if (!html) {
      send(res, 404, "text/plain", "That game is not in the stash.");
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.end(html);
  } catch (error) {
    console.error(`Failed to load game ${id}:`, error.message);
    send(res, 502, "text/plain", "The game file could not be loaded. Try again.");
  }
}
