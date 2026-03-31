import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { readFileSync } from "fs";
import path from "path";
import {
  createSession,
  cleanupSessions,
  getSession,
  getSessionById,
  joinSession,
  isNameTaken,
  getPlayers,
  getPlayer,
  getPlayerByToken,
  startGame,
  finishSession,
  drawNumber,
  getDrawnNumbers,
  markNumber,
  claimBingo,
  getWinners,
  addChatMessage,
  getRecentChatMessages,
  exportRankings,
  checkFourInRow,
} from "./game.js";
import { subscribe, broadcast } from "./sse.js";

const app = new Hono();

const CHAT_COLORS = [
  "#ffffff", "#ffdd57", "#ff6b6b", "#48dbfb", "#ff9ff3",
  "#54a0ff", "#5f27cd", "#00d2d3", "#ff9f43", "#10ac84",
];

const RANK_LABELS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];

// Chat rate limiting: max 1 message per 1.5 seconds per player per session
const chatLastSent = new Map<string, number>();

// POST /api/create-session
app.post("/api/create-session", async (c) => {
  const form = await c.req.formData();
  const maxWinners = parseInt(form.get("maxWinners") as string) || 3;
  const session = createSession(Math.max(1, Math.min(10, maxWinners)));
  if (!session) return c.json({ error: "Server is full, try again later" }, 503);
  return c.json({ code: session.code, token: session.host_token });
});

// POST /api/join
app.post("/api/join", async (c) => {
  const form = await c.req.formData();
  const code = (form.get("code") as string)?.trim().toUpperCase();
  const playerName = (form.get("playerName") as string)?.trim();
  if (!code || !playerName) return c.json({ error: "Session code and name are required" }, 400);

  const session = getSession(code);
  if (!session) return c.json({ error: "Session not found" }, 404);
  if (session.status === "finished") return c.json({ error: "Game has already ended" }, 400);
  if (session.status === "playing") return c.json({ error: "Game has already started" }, 400);

  if (isNameTaken(session.id, playerName)) return c.json({ error: "Name already taken" }, 409);

  const playerCount = getPlayers(session.id).length;
  if (playerCount >= 1000) return c.json({ error: "Room is full" }, 400);

  const result = joinSession(session.id, playerName);
  if (!result) return c.json({ error: "Failed to join session" }, 500);

  broadcast(session.id, {
    type: "player_joined",
    player: { id: result.player.id, name: result.player.name, marked_count: 0 },
  });

  return c.json({ code: session.code, playerId: result.player.id, token: result.token });
});

// GET /api/host/:code?token=...
app.get("/api/host/:code", (c) => {
  const token = c.req.query("token");
  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);
  if (!token || session.host_token !== token) return c.json({ error: "Unauthorized" }, 403);

  const drawnNumbers = getDrawnNumbers(session.id);
  return c.json({
    session: {
      id: session.id,
      code: session.code,
      host_name: session.host_name,
      host_token: session.host_token,
      status: session.status,
      max_winners: session.max_winners,
      current_number: session.current_number,
    },
    players: getPlayers(session.id).map((p) => {
      const validMarked = p.marked.filter((n) => drawnNumbers.includes(n) || n === 0);
      return {
        id: p.id,
        name: p.name,
        marked_count: p.marked.length,
        near_bingo: checkFourInRow(p.board, validMarked),
      };
    }),
    drawn_numbers: drawnNumbers,
    winners: getWinners(session.id),
    recent_chats: getRecentChatMessages(session.id, 0).slice(-20),
  });
});

// GET /api/player/:code?token=...
app.get("/api/player/:code", (c) => {
  const token = c.req.query("token");
  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);
  if (!token) return c.json({ error: "Unauthorized" }, 403);

  const player = getPlayerByToken(session.id, token);
  if (!player) return c.json({ error: "Unauthorized" }, 403);

  return c.json({
    session: {
      id: session.id,
      code: session.code,
      status: session.status,
      max_winners: session.max_winners,
      current_number: session.current_number,
    },
    player: {
      id: player.id,
      name: player.name,
      token: player.token,
      board: player.board,
      marked: player.marked,
    },
    drawn_numbers: getDrawnNumbers(session.id),
    winners: getWinners(session.id),
    recent_chats: getRecentChatMessages(session.id, 0).slice(-20),
  });
});

// GET /api/sse/:code
app.get("/api/sse/:code", (c) => {
  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      const drawnNumbers = getDrawnNumbers(session.id);
      const initialData = {
        type: "init",
        session: {
          id: session.id,
          code: session.code,
          status: session.status,
          max_winners: session.max_winners,
          current_number: session.current_number,
        },
        players: getPlayers(session.id).map((p) => {
          const validMarked = p.marked.filter((n) => drawnNumbers.includes(n) || n === 0);
          return {
            id: p.id,
            name: p.name,
            marked_count: p.marked.length,
            near_bingo: checkFourInRow(p.board, validMarked),
          };
        }),
        drawn_numbers: drawnNumbers,
        winners: getWinners(session.id),
        recent_chats: getRecentChatMessages(session.id, 0).slice(-20),
      };

      controller.enqueue(encoder.encode(`data: ${JSON.stringify(initialData)}\n\n`));

      unsubscribe = subscribe(session.id, (data) => {
        if (!closed) {
          try {
            controller.enqueue(encoder.encode(`data: ${data}\n\n`));
          } catch {}
        }
      });

      const heartbeat = setInterval(() => {
        if (closed) {
          clearInterval(heartbeat);
          return;
        }
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 15000);

      c.req.raw.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(heartbeat);
        unsubscribe?.();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      closed = true;
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});

// POST /api/start/:code
app.post("/api/start/:code", async (c) => {
  const form = await c.req.formData();
  const hostToken = form.get("hostToken") as string;

  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);
  if (session.host_token !== hostToken) return c.json({ error: "Unauthorized" }, 403);
  if (session.status !== "waiting") return c.json({ error: "Already started" }, 400);

  startGame(session.id);
  const players = getPlayers(session.id);

  broadcast(session.id, {
    type: "game_started",
    players: players.map((p) => ({ id: p.id, name: p.name })),
  });

  return c.json({ ok: true });
});

// POST /api/draw/:code
app.post("/api/draw/:code", async (c) => {
  const form = await c.req.formData();
  const hostToken = form.get("hostToken") as string;

  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);
  if (session.host_token !== hostToken) return c.json({ error: "Unauthorized" }, 403);
  if (session.status !== "playing") return c.json({ error: "Game not started" }, 400);

  const number = drawNumber(session.id);
  if (number === null) return c.json({ error: "No more numbers" }, 400);

  broadcast(session.id, { type: "number_drawn", number });

  // Auto-finish if all 75 numbers have been exhausted
  const drawnCount = getDrawnNumbers(session.id).length;
  if (drawnCount >= 75) {
    finishSession(session.id);
    broadcast(session.id, {
      type: "bingo",
      player_id: null,
      player_name: null,
      rank: null,
      winners: getWinners(session.id),
      game_finished: true,
    });
  }

  return c.json({ number });
});

// POST /api/mark/:code
app.post("/api/mark/:code", async (c) => {
  const form = await c.req.formData();
  const playerId = form.get("playerId") as string;
  const token = form.get("token") as string;
  const number = parseInt(form.get("number") as string);

  const session = getSession(c.req.param("code"));
  if (!session || session.status !== "playing") return c.json({ error: "Not found" }, 404);

  const player = getPlayer(playerId);
  if (!player || player.token !== token || player.session_id !== session.id)
    return c.json({ error: "Unauthorized" }, 403);

  const drawnNumbers = getDrawnNumbers(session.id);
  if (number !== 0 && !drawnNumbers.includes(number))
    return c.json({ error: "Number not drawn" }, 400);

  const validBefore = player.marked.filter((n) => drawnNumbers.includes(n) || n === 0);
  const wasNearBingo = checkFourInRow(player.board, validBefore);

  markNumber(playerId, number);

  const updated = getPlayer(playerId);
  if (updated) {
    const validAfter = updated.marked.filter((n) => drawnNumbers.includes(n) || n === 0);
    if (checkFourInRow(updated.board, validAfter) && !wasNearBingo) {
      broadcast(session.id, {
        type: "near_bingo",
        player_id: playerId,
        player_name: player.name,
      });
    }
  }

  return c.json({ success: true });
});

// POST /api/bingo/:code
app.post("/api/bingo/:code", async (c) => {
  const form = await c.req.formData();
  const playerId = form.get("playerId") as string;
  const token = form.get("token") as string;

  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);

  const player = getPlayer(playerId);
  if (!player || player.token !== token || player.session_id !== session.id)
    return c.json({ error: "Unauthorized" }, 403);

  const result = claimBingo(session.id, playerId, player.name);
  if (!result) return c.json({ error: "Bingo not valid or already claimed" }, 400);

  const winners = getWinners(session.id);
  const freshSession = getSessionById(session.id);

  broadcast(session.id, {
    type: "bingo",
    player_id: playerId,
    player_name: player.name,
    rank: result.rank,
    rank_label: RANK_LABELS[result.rank - 1] || `${result.rank}th`,
    winners,
    game_finished: freshSession?.status === "finished",
  });

  return c.json({ rank: result.rank });
});

// POST /api/chat/:code
app.post("/api/chat/:code", async (c) => {
  const form = await c.req.formData();
  const playerName = (form.get("playerName") as string)?.trim();
  const message = (form.get("message") as string)?.trim();
  const colorIndex = parseInt(form.get("colorIndex") as string) || 0;

  const token = (form.get("token") as string)?.trim();
  if (!playerName || !message || !token) return c.json({ error: "Missing fields" }, 400);

  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);

  const chatPlayer = getPlayerByToken(session.id, token);
  if (!chatPlayer || chatPlayer.name !== playerName) return c.json({ error: "Unauthorized" }, 403);

  const rateLimitKey = `${session.id}:${playerName}`;
  const lastSent = chatLastSent.get(rateLimitKey) ?? 0;
  if (Date.now() - lastSent < 1500) return c.json({ error: "Too fast" }, 429);
  chatLastSent.set(rateLimitKey, Date.now());

  const color = CHAT_COLORS[colorIndex % CHAT_COLORS.length];
  const chat = addChatMessage(session.id, playerName, message, color);

  broadcast(session.id, {
    type: "chat",
    id: chat.id,
    player_name: chat.player_name,
    message: chat.message,
    color: chat.color,
  });

  return c.json({ ok: true });
});

// GET /api/export/:code?token=...
app.get("/api/export/:code", (c) => {
  const token = c.req.query("token");
  const session = getSession(c.req.param("code"));
  if (!session) return c.json({ error: "Not found" }, 404);
  if (!token || session.host_token !== token) return c.json({ error: "Unauthorized" }, 403);

  const csv = exportRankings(session.id);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bingo-rankings-${c.req.param("code")}.csv"`,
    },
  });
});

// Serve static files + SPA fallback in production
if (process.env.NODE_ENV !== "development") {
  app.use("/*", serveStatic({ root: "./dist/client" }));
  app.get("*", (c) => {
    const html = readFileSync(path.join(process.cwd(), "dist/client/index.html"), "utf-8");
    return c.html(html);
  });
}

const port = parseInt(process.env.PORT || "3000");
serve({ fetch: app.fetch, port });
console.log(`Hono server running on port ${port}`);

// Cleanup expired sessions every 6 hours
setInterval(() => {
  cleanupSessions();
  // Purge stale chat rate-limit entries older than 1 minute
  const cutoff = Date.now() - 60_000;
  for (const [key, ts] of chatLastSent) {
    if (ts < cutoff) chatLastSent.delete(key);
  }
}, 6 * 60 * 60 * 1000);
