// Vercel function: the Bare transport endpoint used by Scramjet.
// WebSocket upgrades do not work on Vercel functions, so pages that open their
// own WebSockets degrade; ordinary HTTP browsing is unaffected.

import { createBareServer } from "@tomphttp/bare-server-node";

const bare = createBareServer("/api/bare/", {
  logErrors: false,
  connectionLimiter: {
    maxConnectionsPerIP: 500,
    windowDuration: 60,
    blockDuration: 10,
  },
});

export const config = { api: { bodyParser: false } };

export default function handler(req, res) {
  bare.routeRequest(req, res);
}
