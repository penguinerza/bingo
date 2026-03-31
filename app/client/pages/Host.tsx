import { useEffect, useRef, useState } from "react";
import { useParams } from "wouter";
import { NicoChat } from "../components/NicoChat";
import { Rankings } from "../components/Rankings";
import { useLang, tr, LangSwitcher } from "../i18n";

type SessionData = {
  id: string;
  code: string;
  host_token: string;
  status: "waiting" | "playing" | "finished";
  max_winners: number;
  current_number: number | null;
};

type PlayerData = {
  id: string;
  name: string;
  marked_count: number;
  near_bingo: boolean;
};

type Winner = {
  id: number;
  player_name: string;
  rank: number;
  achieved_at: number;
  player_id: string;
};

type ChatMsg = {
  id: number;
  player_name: string;
  message: string;
  color: string;
};

export function Host() {
  const { code } = useParams<{ code: string }>();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const { t } = useLang();

  const [session, setSession] = useState<SessionData | null>(null);
  const [players, setPlayers] = useState<PlayerData[]>([]);
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [currentNumber, setCurrentNumber] = useState<number | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [nearBingoPlayerIds, setNearBingoPlayerIds] = useState<Set<string>>(new Set());
  const [connectionStatus, setConnectionStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    fetch(`/api/host/${code}?token=${token}`)
      .then((r) => {
        if (r.status === 403 || r.status === 404) {
          window.location.href = "/";
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (!data) return;
        setSession(data.session);
        setPlayers(data.players);
        setDrawnNumbers(data.drawn_numbers);
        setWinners(data.winners);
        setChatMessages(data.recent_chats);
        setCurrentNumber(data.session.current_number);
        setNearBingoPlayerIds(new Set(data.players.filter((p: PlayerData) => p.near_bingo).map((p: PlayerData) => p.id)));
        setLoading(false);
      })
      .catch(() => setError(t.loadError));
  }, [code, token]);

  useEffect(() => {
    if (loading) return;

    function connect() {
      setConnectionStatus("connecting");
      const es = new EventSource(`/api/sse/${code}`);
      eventSourceRef.current = es;

      es.onopen = () => setConnectionStatus("connected");

      es.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.type === "init") {
          setSession(data.session);
          setDrawnNumbers(data.drawn_numbers);
          setWinners(data.winners);
          setCurrentNumber(data.session.current_number);
          setPlayers(data.players || []);
          setNearBingoPlayerIds(new Set((data.players || []).filter((p: PlayerData) => p.near_bingo).map((p: PlayerData) => p.id)));
          if (data.recent_chats?.length > 0) setChatMessages(data.recent_chats);
        } else if (data.type === "number_drawn") {
          setDrawnNumbers((prev) => [...prev, data.number]);
          setCurrentNumber(data.number);
        } else if (data.type === "player_joined") {
          setPlayers((prev) => {
            if (prev.find((p) => p.id === data.player.id)) return prev;
            return [...prev, data.player];
          });
        } else if (data.type === "game_started") {
          setSession((s) => s ? { ...s, status: "playing" } : s);
          setPlayers(data.players || []);
        } else if (data.type === "near_bingo") {
          setNearBingoPlayerIds((prev) => new Set([...prev, data.player_id]));
        } else if (data.type === "bingo") {
          setWinners(data.winners);
          if (data.game_finished) setSession((s) => s ? { ...s, status: "finished" } : s);
        } else if (data.type === "chat") {
          setChatMessages((prev) => [
            ...prev,
            { id: data.id, player_name: data.player_name, message: data.message, color: data.color },
          ]);
        }
      };

      es.onerror = () => {
        setConnectionStatus("disconnected");
        es.close();
        setTimeout(connect, 3000);
      };
    }

    connect();
    return () => eventSourceRef.current?.close();
  }, [code, loading]);

  const handleStart = async () => {
    const form = new FormData();
    form.append("hostToken", token);
    await fetch(`/api/start/${code}`, { method: "POST", body: form });
  };

  const handleDraw = async () => {
    if (isDrawing) return;
    setIsDrawing(true);
    const form = new FormData();
    form.append("hostToken", token);
    try {
      const res = await fetch(`/api/draw/${code}`, { method: "POST", body: form });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error);
      }
    } finally {
      setIsDrawing(false);
    }
  };

  const copyLink = () => {
    const link = `${window.location.origin}/session/${code}`;
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center">
        <p className="text-white/60">{t.loading}</p>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center">
        <p className="text-red-400">{error ?? t.sessionNotFound}</p>
      </div>
    );
  }

  const joinUrl = `${window.location.origin}/session/${code}`;
  const statusLabel =
    session.status === "waiting" ? t.waiting :
    session.status === "playing" ? t.playing : t.finished;
  const connLabel =
    connectionStatus === "connected" ? t.connected :
    connectionStatus === "connecting" ? t.connecting : t.disconnected;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      <NicoChat messages={chatMessages} />

      <div className="max-w-3xl mx-auto p-4 pb-8">
        {/* Header */}
        <div className="flex items-center justify-between py-4 mb-4">
          <div>
            <p className="text-indigo-300 text-xs">{t.hostPanel}</p>
            <h1 className="text-white font-black text-2xl">🎯 BINGO</h1>
          </div>
          <div className="text-center">
            <p className="text-white/60 text-xs">{t.sessionCode}</p>
            <p className="text-white font-black text-2xl tracking-widest">{code}</p>
          </div>
          <div className="flex items-center gap-3">
            <LangSwitcher />
            <div className="flex items-center gap-1.5">
              <div className={`w-2 h-2 rounded-full ${
                connectionStatus === "connected" ? "bg-green-400" :
                connectionStatus === "connecting" ? "bg-yellow-400 animate-pulse" :
                "bg-red-400"
              }`} />
              <span className={`text-xs ${
                session.status === "playing" ? "text-green-400" :
                session.status === "finished" ? "text-red-400" : "text-yellow-400"
              }`}>
                {statusLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Host URL warning */}
        <div className="mb-4 px-4 py-2.5 bg-yellow-500/10 border border-yellow-500/30 rounded-xl text-yellow-300 text-xs">
          {t.hostUrlWarning}
        </div>

        {/* Share section */}
        <div className="mb-4 p-4 bg-white/5 rounded-2xl border border-white/10">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <p className="text-white/60 text-xs">{t.joinLink}</p>
              <p className="text-white text-sm font-mono truncate max-w-xs">{joinUrl}</p>
            </div>
            <button
              onClick={copyLink}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm rounded-xl transition-all"
            >
              {copied ? t.copied : t.copyLink}
            </button>
          </div>
          <p className="text-white/40 text-xs mt-2">{t.shareHint}</p>
        </div>

        {/* Controls */}
        {session.status === "waiting" && (
          <div className="mb-4">
            <button
              onClick={handleStart}
              disabled={players.length === 0}
              className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white font-black text-xl rounded-2xl shadow-2xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {tr(t.startGame, { n: players.length })}
            </button>
            {players.length === 0 && (
              <p className="text-white/40 text-xs text-center mt-2">{t.waitForPlayers}</p>
            )}
          </div>
        )}

        {session.status === "playing" && (
          <>
            <div className="mb-4 text-center">
              <p className="text-white/60 text-sm mb-2">{t.currentNumber}</p>
              <div className="inline-flex items-center justify-center w-28 h-28 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 shadow-2xl">
                <span className="text-5xl font-black text-white">
                  {currentNumber ?? "?"}
                </span>
              </div>
              <p className="text-white/40 text-sm mt-2">
                {tr(t.drawnCount, { n: drawnNumbers.length })}
              </p>
            </div>

            <button
              onClick={handleDraw}
              disabled={isDrawing || drawnNumbers.length >= 75}
              className="w-full py-4 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-400 hover:to-purple-500 text-white font-black text-xl rounded-2xl shadow-2xl transition-all disabled:opacity-50 mb-4"
            >
              {isDrawing ? "..." : t.drawNumber}
            </button>
          </>
        )}

        {session.status === "finished" && (
          <div className="mb-4 p-4 bg-gradient-to-r from-yellow-500/20 to-orange-500/20 rounded-2xl border border-yellow-500/30 text-center">
            <p className="text-yellow-300 font-black text-2xl mb-1">{t.gameFinished}</p>
            <a
              href={`/api/export/${code}?token=${session.host_token}`}
              className="inline-block mt-2 px-6 py-2 bg-green-600 hover:bg-green-500 text-white rounded-xl font-semibold transition-all"
            >
              {t.exportCSV}
            </a>
          </div>
        )}

        {/* Players list */}
        <div className="mb-4 p-4 bg-white/5 rounded-2xl border border-white/10">
          <h3 className="text-white font-bold mb-3">
            {tr(t.playersTitle, { n: players.length })}
          </h3>
          {players.length === 0 ? (
            <p className="text-white/40 text-sm">{t.noPlayers}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {players.map((p) => {
                const isWinner = winners.find((w) => w.player_id === p.id);
                const isNearBingo = !isWinner && nearBingoPlayerIds.has(p.id);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-2 p-2 rounded-lg ${
                      isWinner
                        ? "bg-yellow-500/20 border border-yellow-500/40"
                        : isNearBingo
                        ? "bg-orange-500/20 border border-orange-500/40"
                        : "bg-white/5"
                    }`}
                  >
                    {isWinner && <span>🏆</span>}
                    {isNearBingo && <span>🔥</span>}
                    <div>
                      <p className="text-white text-sm font-semibold">{p.name}</p>
                      <p className="text-white/40 text-xs">
                        {tr(t.markedCount, { n: p.marked_count })}
                        {isNearBingo && (
                          <span className="ml-1 text-orange-400">{t.nearBingo}</span>
                        )}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Rankings */}
        <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
          <Rankings
            winners={winners}
            maxWinners={session.max_winners}
            sessionCode={code}
            showExport={session.status === "finished"}
            hostToken={session.host_token}
          />
        </div>

        {/* Drawn numbers */}
        {drawnNumbers.length > 0 && (
          <div className="mt-4 p-4 bg-white/5 rounded-2xl border border-white/10">
            <p className="text-white/60 text-xs mb-2">
              {tr(t.drawnTitle, { n: drawnNumbers.length })}
            </p>
            <div className="flex flex-wrap gap-1">
              {drawnNumbers.map((n, i) => (
                <span
                  key={n}
                  className={`w-7 h-7 flex items-center justify-center text-xs font-bold rounded-full
                    ${i === drawnNumbers.length - 1
                      ? "bg-yellow-400 text-black ring-2 ring-white"
                      : "bg-white/20 text-white/80"}`}
                >
                  {n}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
