import { v4 as uuidv4 } from "uuid";
import getDb from "./db.js";

export type Session = {
  id: string;
  code: string;
  host_name: string;
  host_token: string;
  status: "waiting" | "playing" | "finished";
  max_winners: number;
  current_number: number | null;
  created_at: number;
};

export type Player = {
  id: string;
  session_id: string;
  name: string;
  token: string;
  board: number[][];
  marked: number[];
  joined_at: number;
};

export type DrawnNumber = {
  id: number;
  session_id: string;
  number: number;
  drawn_at: number;
};

export type Winner = {
  id: number;
  session_id: string;
  player_id: string;
  player_name: string;
  rank: number;
  achieved_at: number;
};

export type ChatMessage = {
  id: number;
  session_id: string;
  player_name: string;
  message: string;
  color: string;
  created_at: number;
};

function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function generateBoard(): number[][] {
  const board: number[][] = [];
  const cols = [
    shuffle(range(1, 15)),
    shuffle(range(16, 30)),
    shuffle(range(31, 45)),
    shuffle(range(46, 60)),
    shuffle(range(61, 75)),
  ];
  for (let row = 0; row < 5; row++) {
    board.push([
      cols[0][row],
      cols[1][row],
      cols[2][row],
      cols[3][row],
      cols[4][row],
    ]);
  }
  // Free space in center
  board[2][2] = 0;
  return board;
}

function range(min: number, max: number): number[] {
  const arr = [];
  for (let i = min; i <= max; i++) arr.push(i);
  return arr;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function checkFourInRow(board: number[][], marked: number[]): boolean {
  const s = new Set([...marked, 0]);
  const m = (r: number, c: number) => s.has(board[r][c]) || board[r][c] === 0;
  for (let r = 0; r < 5; r++) {
    if ([0,1,2,3].every(i => m(r, i)) || [1,2,3,4].every(i => m(r, i))) return true;
  }
  for (let c = 0; c < 5; c++) {
    if ([0,1,2,3].every(i => m(i, c)) || [1,2,3,4].every(i => m(i, c))) return true;
  }
  if ([0,1,2,3].every(i => m(i, i)) || [1,2,3,4].every(i => m(i, i))) return true;
  if ([0,1,2,3].every(i => m(i, 4-i)) || [1,2,3,4].every(i => m(i, 4-i))) return true;
  return false;
}

export function checkBingo(board: number[][], marked: number[]): boolean {
  const markedSet = new Set(marked);
  markedSet.add(0); // free space

  const isMarked = (r: number, c: number) =>
    markedSet.has(board[r][c]) || board[r][c] === 0;

  // Rows
  for (let r = 0; r < 5; r++) {
    if ([0, 1, 2, 3, 4].every((c) => isMarked(r, c))) return true;
  }
  // Cols
  for (let c = 0; c < 5; c++) {
    if ([0, 1, 2, 3, 4].every((r) => isMarked(r, c))) return true;
  }
  // Diagonals
  if ([0, 1, 2, 3, 4].every((i) => isMarked(i, i))) return true;
  if ([0, 1, 2, 3, 4].every((i) => isMarked(i, 4 - i))) return true;

  return false;
}

const MAX_ACTIVE_SESSIONS = 20;

export function cleanupSessions(): void {
  const db = getDb();
  const expired = db
    .prepare(`SELECT id FROM sessions WHERE created_at < unixepoch() - 86400`)
    .all() as { id: string }[];
  if (expired.length === 0) return;

  const cleanup = db.transaction(() => {
    for (const { id } of expired) {
      db.prepare("DELETE FROM chat_messages WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM drawn_numbers WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM winners WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM players WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM sessions WHERE id = ?").run(id);
    }
  });
  cleanup();
}

export function createSession(maxWinners: number): Session | null {
  const db = getDb();
  cleanupSessions();

  const { cnt } = db
    .prepare(`SELECT COUNT(*) as cnt FROM sessions WHERE status IN ('waiting', 'playing')`)
    .get() as { cnt: number };
  if (cnt >= MAX_ACTIVE_SESSIONS) return null;

  let code = generateCode();
  while (db.prepare("SELECT id FROM sessions WHERE code = ?").get(code)) {
    code = generateCode();
  }
  const id = uuidv4();
  const hostToken = uuidv4();

  db.prepare(
    `INSERT INTO sessions (id, code, host_name, host_token, max_winners) VALUES (?, ?, ?, ?, ?)`
  ).run(id, code, "", hostToken, maxWinners);

  return db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as Session;
}

export function getSession(code: string): Session | null {
  const db = getDb();
  return (
    (db.prepare("SELECT * FROM sessions WHERE code = ?").get(code) as Session) || null
  );
}

export function getSessionById(id: string): Session | null {
  const db = getDb();
  return (
    (db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as Session) || null
  );
}

export function isNameTaken(sessionId: string, name: string): boolean {
  const db = getDb();
  return !!db.prepare("SELECT id FROM players WHERE session_id = ? AND name = ?").get(sessionId, name);
}

export function joinSession(
  sessionId: string,
  name: string,
): { player: Player; token: string } | null {
  const db = getDb();
  const id = uuidv4();
  const token = uuidv4();
  const board = generateBoard();

  db.prepare(
    `INSERT INTO players (id, session_id, name, token, board, marked) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, sessionId, name, token, JSON.stringify(board), "[]");

  const player = db.prepare("SELECT * FROM players WHERE id = ?").get(id) as any;
  return {
    player: {
      ...player,
      board: JSON.parse(player.board),
      marked: JSON.parse(player.marked),
    },
    token,
  };
}

export function getPlayers(sessionId: string): Player[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM players WHERE session_id = ? ORDER BY joined_at ASC")
    .all(sessionId) as any[];
  return rows.map((r) => ({
    ...r,
    board: JSON.parse(r.board),
    marked: JSON.parse(r.marked),
  }));
}

export function getPlayer(playerId: string): Player | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as any;
  if (!row) return null;
  return {
    ...row,
    board: JSON.parse(row.board),
    marked: JSON.parse(row.marked),
  };
}

export function getPlayerByToken(sessionId: string, token: string): Player | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM players WHERE session_id = ? AND token = ?")
    .get(sessionId, token) as any;
  if (!row) return null;
  return {
    ...row,
    board: JSON.parse(row.board),
    marked: JSON.parse(row.marked),
  };
}

export function startGame(sessionId: string): void {
  const db = getDb();
  db.prepare("UPDATE sessions SET status = 'playing' WHERE id = ?").run(sessionId);
}

export function finishSession(sessionId: string): void {
  const db = getDb();
  db.prepare("UPDATE sessions SET status = 'finished' WHERE id = ?").run(sessionId);
}

export function drawNumber(sessionId: string): number | null {
  const db = getDb();
  const drawn = db
    .prepare("SELECT number FROM drawn_numbers WHERE session_id = ? ORDER BY drawn_at ASC")
    .all(sessionId)
    .map((r: any) => r.number);

  const available = range(1, 75).filter((n) => !drawn.includes(n));
  if (available.length === 0) return null;

  const number = available[Math.floor(Math.random() * available.length)];
  db.prepare("INSERT INTO drawn_numbers (session_id, number) VALUES (?, ?)").run(sessionId, number);
  db.prepare("UPDATE sessions SET current_number = ? WHERE id = ?").run(number, sessionId);
  return number;
}

export function getDrawnNumbers(sessionId: string): number[] {
  const db = getDb();
  return (
    db
      .prepare("SELECT number FROM drawn_numbers WHERE session_id = ? ORDER BY drawn_at ASC")
      .all(sessionId) as any[]
  ).map((r) => r.number);
}

export function markNumber(
  playerId: string,
  number: number
): { success: boolean; hasBingo: boolean } {
  const db = getDb();
  const row = db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as any;
  if (!row) return { success: false, hasBingo: false };

  const marked: number[] = JSON.parse(row.marked);
  if (!marked.includes(number)) {
    marked.push(number);
    db.prepare("UPDATE players SET marked = ? WHERE id = ?").run(
      JSON.stringify(marked),
      playerId
    );
  }

  const board: number[][] = JSON.parse(row.board);
  const hasBingo = checkBingo(board, marked);
  return { success: true, hasBingo };
}

export function claimBingo(
  sessionId: string,
  playerId: string,
  playerName: string
): { rank: number } | null {
  const db = getDb();
  const session = getSessionById(sessionId);
  if (!session || session.status !== "playing") return null;

  const existing = db
    .prepare("SELECT * FROM winners WHERE session_id = ? AND player_id = ?")
    .get(sessionId, playerId);
  if (existing) return null;

  const player = getPlayer(playerId);
  if (!player) return null;
  const drawnNumbers = getDrawnNumbers(sessionId);
  const validMarked = player.marked.filter((n) => drawnNumbers.includes(n) || n === 0);
  if (!checkBingo(player.board, validMarked)) return null;

  const currentWinners = db
    .prepare("SELECT COUNT(*) as cnt FROM winners WHERE session_id = ?")
    .get(sessionId) as any;
  const rank = currentWinners.cnt + 1;

  db.prepare(
    "INSERT INTO winners (session_id, player_id, player_name, rank) VALUES (?, ?, ?, ?)"
  ).run(sessionId, playerId, playerName, rank);

  const totalPlayers = (
    db.prepare("SELECT COUNT(*) as cnt FROM players WHERE session_id = ?").get(sessionId) as any
  ).cnt;

  if (rank >= session.max_winners || rank >= totalPlayers) {
    db.prepare("UPDATE sessions SET status = 'finished' WHERE id = ?").run(sessionId);
  }

  return { rank };
}

export function getWinners(sessionId: string): Winner[] {
  const db = getDb();
  return db
    .prepare("SELECT * FROM winners WHERE session_id = ? ORDER BY rank ASC")
    .all(sessionId) as Winner[];
}

export function addChatMessage(
  sessionId: string,
  playerName: string,
  message: string,
  color: string
): ChatMessage {
  const db = getDb();
  const result = db
    .prepare("INSERT INTO chat_messages (session_id, player_name, message, color) VALUES (?, ?, ?, ?)")
    .run(sessionId, playerName, message.slice(0, 200), color);
  return db
    .prepare("SELECT * FROM chat_messages WHERE id = ?")
    .get(result.lastInsertRowid) as ChatMessage;
}

export function getRecentChatMessages(sessionId: string, afterId: number = 0): ChatMessage[] {
  const db = getDb();
  return db
    .prepare(
      "SELECT * FROM chat_messages WHERE session_id = ? AND id > ? ORDER BY id ASC LIMIT 50"
    )
    .all(sessionId, afterId) as ChatMessage[];
}

function csvCell(value: string | number): string {
  const s = String(value);
  const sanitized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return sanitized.includes(",") || sanitized.includes('"') || sanitized.includes("\n")
    ? `"${sanitized.replace(/"/g, '""')}"`
    : sanitized;
}

export function exportRankings(sessionId: string): string {
  const winners = getWinners(sessionId);
  const rows = [
    ["Rank", "Player Name", "Time"],
    ...winners.map((w) => [
      w.rank,
      w.player_name,
      new Date(w.achieved_at * 1000).toISOString(),
    ]),
  ];
  return rows.map((r) => r.map(csvCell).join(",")).join("\n");
}
