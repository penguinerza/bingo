import { useEffect, useRef, useState } from "react";
import { useParams } from "wouter";
import { BingoBoard } from "../components/BingoBoard";
import { NicoChat } from "../components/NicoChat";
import { Rankings } from "../components/Rankings";
import { useLang, tr, LangSwitcher } from "../i18n";

type SessionData = {
  id: string;
  code: string;
  status: "waiting" | "playing" | "finished";
  max_winners: number;
  current_number: number | null;
};

type PlayerData = {
  id: string;
  name: string;
  token: string;
  board: number[][];
  marked: number[];
};

type Winner = {
  id: number;
  player_name: string;
  rank: number;
  achieved_at: number;
};

type ChatMsg = {
  id: number;
  player_name: string;
  message: string;
  color: string;
};

const CHAT_COLORS = [
  "#ffffff", "#ffdd57", "#ff6b6b", "#48dbfb", "#ff9ff3",
  "#54a0ff", "#00d2d3", "#ff9f43",
];

const MEDALS = ["🥇", "🥈", "🥉"];

function checkBingo(board: number[][], marked: number[]): boolean {
  const s = new Set([...marked, 0]);
  const m = (r: number, c: number) => s.has(board[r][c]) || board[r][c] === 0;
  for (let r = 0; r < 5; r++) {
    if ([0, 1, 2, 3, 4].every((c) => m(r, c))) return true;
  }
  for (let c = 0; c < 5; c++) {
    if ([0, 1, 2, 3, 4].every((r) => m(r, c))) return true;
  }
  if ([0, 1, 2, 3, 4].every((i) => m(i, i))) return true;
  if ([0, 1, 2, 3, 4].every((i) => m(i, 4 - i))) return true;
  return false;
}

/** 4 consecutive marked in any row / col / diagonal (reach / リーチ) */
function checkNearBingo(board: number[][], marked: number[]): boolean {
  const s = new Set([...marked, 0]);
  const m = (r: number, c: number) => s.has(board[r][c]) || board[r][c] === 0;
  for (let r = 0; r < 5; r++) {
    if ([0,1,2,3].every(i => m(r,i)) || [1,2,3,4].every(i => m(r,i))) return true;
  }
  for (let c = 0; c < 5; c++) {
    if ([0,1,2,3].every(i => m(i,c)) || [1,2,3,4].every(i => m(i,c))) return true;
  }
  if ([0,1,2,3].every(i => m(i,i)) || [1,2,3,4].every(i => m(i,i))) return true;
  if ([0,1,2,3].every(i => m(i,4-i)) || [1,2,3,4].every(i => m(i,4-i))) return true;
  return false;
}

export function Session() {
  const { code } = useParams<{ code: string }>();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const { t } = useLang();

  const [session, setSession] = useState<SessionData | null>(null);
  const [player, setPlayer] = useState<PlayerData | null>(null);
  const [marked, setMarked] = useState<number[]>([]);
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [colorIndex, setColorIndex] = useState(0);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [claimedBingo, setClaimedBingo] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [showBingoBanner, setShowBingoBanner] = useState(false);
  const [showBingoTutorial, setShowBingoTutorial] = useState(false); // how-to-play on entry
  const [hasBingo, setHasBingo] = useState(false);
  const [hasNearBingo, setHasNearBingo] = useState(false);
  const [showRankings, setShowRankings] = useState(false);
  const [currentNumber, setCurrentNumber] = useState<number | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [loading, setLoading] = useState(true);

  const playerRef = useRef<PlayerData | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const tutorialShownRef = useRef(false);

  useEffect(() => { playerRef.current = player; }, [player]);

  // Load initial data + catch-up auto-mark for missed numbers
  useEffect(() => {
    // No token = new visitor arriving via share link; redirect to home with code pre-filled
    if (!token) {
      window.location.href = `/?code=${code}`;
      return;
    }

    fetch(`/api/player/${code}?token=${token}`)
      .then((r) => {
        if (r.status === 403 || r.status === 404) {
          window.location.href = "/";
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (!data) return;

        // Catch-up: mark drawn numbers that are on board but not yet recorded
        let initialMarked: number[] = data.player.marked;
        if (data.session.status === "playing" && data.drawn_numbers.length > 0) {
          const boardNums = new Set(
            (data.player.board as number[][]).flat().filter((n: number) => n !== 0)
          );
          const toMark = (data.drawn_numbers as number[]).filter(
            (n: number) => boardNums.has(n) && !initialMarked.includes(n)
          );
          if (toMark.length > 0) {
            initialMarked = [...initialMarked, ...toMark];
            toMark.forEach((n: number) => {
              const form = new FormData();
              form.append("playerId", data.player.id);
              form.append("token", data.player.token);
              form.append("number", String(n));
              fetch(`/api/mark/${code}`, { method: "POST", body: form }).catch(() => {});
            });
          }
        }

        // Persist token so the same device auto-rejoins; clear it if game is already finished
        if (data.session.status === "finished") {
          localStorage.removeItem(`bingo_session_${code}`);
        } else {
          localStorage.setItem(`bingo_session_${code}`, token);
        }

        setSession(data.session);
        setPlayer(data.player);
        setMarked(initialMarked);
        setDrawnNumbers(data.drawn_numbers);
        setWinners(data.winners);
        setCurrentNumber(data.session.current_number);
        setLoading(false);
        if (!localStorage.getItem("bingo_tutorial_seen")) {
          setShowBingoTutorial(true);
        }
      })
      .catch(() => {
        window.location.href = "/";
      });
  }, [code, token]);

  // SSE connection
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
        } else if (data.type === "number_drawn") {
          const num = data.number as number;
          setDrawnNumbers((prev) => [...prev, num]);
          setCurrentNumber(num);

          // Auto-mark: if this number is on the player's board, mark it immediately
          const p = playerRef.current;
          if (p) {
            const onBoard = p.board.flat().includes(num);
            if (onBoard) {
              setMarked((prev) => (prev.includes(num) ? prev : [...prev, num]));
              const form = new FormData();
              form.append("playerId", p.id);
              form.append("token", p.token);
              form.append("number", String(num));
              fetch(`/api/mark/${code}`, { method: "POST", body: form }).catch(() => {});
            }
          }
        } else if (data.type === "game_started") {
          setSession((s) => (s ? { ...s, status: "playing" } : s));
        } else if (data.type === "bingo") {
          setWinners(data.winners);
          const p = playerRef.current;
          if (p && data.player_id === p.id) setMyRank(data.rank);
          if (data.game_finished) {
            setSession((s) => (s ? { ...s, status: "finished" } : s));
            localStorage.removeItem(`bingo_session_${code}`);
          }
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

  // Detect bingo / near-bingo and update vibe
  useEffect(() => {
    if (!player || session?.status !== "playing" || claimedBingo) return;
    const hasB = checkBingo(player.board, marked);
    const hasN = !hasB && checkNearBingo(player.board, marked);
    setHasBingo(hasB);
    setHasNearBingo(hasN);
  }, [marked, session?.status, player, claimedBingo]);

  // Manual bingo claim (triggered by button click)
  const handleClaimBingo = async () => {
    if (!player || claimedBingo || claiming || !hasBingo) return;
    setClaiming(true);
    const form = new FormData();
    form.append("playerId", player.id);
    form.append("token", player.token);
    const res = await fetch(`/api/bingo/${code}`, { method: "POST", body: form });
    if (res.ok) {
      const data = await res.json();
      setClaimedBingo(true);
      setMyRank(data.rank);
      setHasBingo(false);
      setHasNearBingo(false);
      setShowBingoBanner(true);
      setTimeout(() => setShowBingoBanner(false), 4000);
    }
    setClaiming(false);
  };

  // Manual mark as fallback
  const handleMark = (number: number) => {
    if (session?.status !== "playing" || !player) return;
    if (!drawnNumbers.includes(number) && number !== 0) return;
    setMarked((prev) => (prev.includes(number) ? prev : [...prev, number]));
    const form = new FormData();
    form.append("playerId", player.id);
    form.append("token", player.token);
    form.append("number", String(number));
    fetch(`/api/mark/${code}`, { method: "POST", body: form }).catch(() => {});
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !player) return;
    const form = new FormData();
    form.append("playerName", player.name);
    form.append("token", player.token);
    form.append("message", chatInput);
    form.append("colorIndex", String(colorIndex));
    await fetch(`/api/chat/${code}`, { method: "POST", body: form });
    setChatInput("");
  };

  if (loading || !session || !player) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 flex items-center justify-center">
        <p className="text-white/60">{t.loading}</p>
      </div>
    );
  }

  const statusLabel =
    session.status === "waiting" ? t.waiting :
    session.status === "playing" ? t.playing : t.finished;

  // Background vibe: changes based on bingo state
  const bgClass = claimedBingo
    ? "from-slate-900 via-purple-950 to-slate-900"
    : hasBingo
    ? "from-yellow-950 via-amber-900 to-yellow-950"
    : hasNearBingo
    ? "from-orange-950 via-red-950 to-orange-950"
    : "from-slate-900 via-purple-950 to-slate-900";

  return (
    <div className={`min-h-screen bg-gradient-to-br ${bgClass} transition-colors duration-700`}>
      <NicoChat messages={chatMessages} />

      {/* Bingo tutorial modal */}
      {showBingoTutorial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-gradient-to-br from-yellow-400 to-orange-500 rounded-3xl shadow-2xl max-w-sm w-full p-6 text-center">
            <div className="text-5xl mb-3">🎊</div>
            <h2 className="text-2xl font-black text-white mb-4">{t.tutorialTitle}</h2>
            <div className="bg-white/20 rounded-2xl p-4 mb-5 space-y-3 text-left">
              <div className="flex items-start gap-2 text-white">
                <span className="text-lg mt-0.5">①</span>
                <div>
                  <p className="font-bold">{t.tutorialStep1Title}</p>
                  <p className="text-sm text-white/80">{t.tutorialStep1Desc}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 text-white">
                <span className="text-lg mt-0.5">②</span>
                <div>
                  <p className="font-bold">{t.tutorialStep2Title}</p>
                  <p className="text-sm text-white/80">{t.tutorialStep2Desc}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 text-white">
                <span className="text-lg mt-0.5">③</span>
                <div>
                  <p className="font-bold">{t.tutorialStep3Title}</p>
                  <p className="text-sm text-white/80">{t.tutorialStep3Desc}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 text-white">
                <span className="text-lg mt-0.5">⚡</span>
                <div>
                  <p className="font-bold">{t.tutorialStep4Title}</p>
                  <p className="text-sm text-white/80">{t.tutorialStep4Desc}</p>
                </div>
              </div>
            </div>
            <button
              onClick={() => { localStorage.setItem("bingo_tutorial_seen", "1"); setShowBingoTutorial(false); }}
              className="w-full py-4 bg-white text-orange-600 font-black text-xl rounded-2xl shadow-lg hover:scale-105 transition-transform"
            >
              {t.tutorialBtn}
            </button>
          </div>
        </div>
      )}

      {/* Near-bingo pulse overlay */}
      {hasNearBingo && (
        <div className="fixed inset-0 pointer-events-none z-10 animate-pulse"
          style={{ boxShadow: "inset 0 0 80px 20px rgba(251,146,60,0.25)" }} />
      )}

      {/* Bingo glow overlay */}
      {hasBingo && !claimedBingo && (
        <div className="fixed inset-0 pointer-events-none z-10 animate-pulse"
          style={{ boxShadow: "inset 0 0 120px 40px rgba(251,191,36,0.35)" }} />
      )}

      {/* Success banner after claiming */}
      {showBingoBanner && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <div className="bg-gradient-to-r from-yellow-400 to-orange-500 px-8 py-3 rounded-2xl shadow-2xl text-center">
            <p className="text-white font-black text-xl">{t.bingoClaimed}</p>
          </div>
        </div>
      )}

      {/* Rank badge */}
      {myRank && !showBingoBanner && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 bg-gradient-to-r from-yellow-500 to-orange-500 text-white px-6 py-2 rounded-full font-black text-lg shadow-2xl">
          {tr(t.youWon, { medal: MEDALS[myRank - 1] ?? `#${myRank}`, n: myRank })}
        </div>
      )}

      <div className="max-w-2xl mx-auto p-4 pb-24">
        {/* Header */}
        <div className="flex items-center justify-between py-4">
          <div>
            <p className="text-purple-300 text-xs">{t.sessionLabel}</p>
            <p className="text-white font-black text-2xl tracking-widest">{code}</p>
          </div>
          <div className="text-center">
            <p className="text-white/60 text-xs">{t.playerLabel}</p>
            <p className="text-white font-bold">{player.name}</p>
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
                session.status === "finished" ? "text-red-400" :
                "text-yellow-400"
              }`}>
                {statusLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Current Number */}
        {session.status === "playing" && (
          <div className="mb-6 text-center">
            <p className="text-white/60 text-sm mb-1">{t.currentNumber}</p>
            <div className={`inline-flex items-center justify-center w-24 h-24 rounded-full shadow-2xl transition-all duration-500 ${
              hasBingo
                ? "bg-gradient-to-br from-yellow-400 to-orange-500 scale-110"
                : hasNearBingo
                ? "bg-gradient-to-br from-orange-500 to-red-600 scale-105"
                : "bg-gradient-to-br from-blue-500 to-purple-600"
            }`}>
              <span className="text-4xl font-black text-white">
                {currentNumber ?? "?"}
              </span>
            </div>
            <p className="text-white/40 text-xs mt-2">
              {tr(t.numbersDrawn, { n: drawnNumbers.length })}
            </p>
          </div>
        )}

        {/* Waiting state */}
        {session.status === "waiting" && (
          <div className="mb-6 text-center p-6 bg-white/5 rounded-2xl border border-white/10">
            <div className="animate-spin text-4xl mb-3">⏳</div>
            <p className="text-white font-semibold">{t.waitingForHost}</p>
            <p className="text-white/50 text-sm mt-1">
              {t.sessionLabel}: <strong className="text-white">{code}</strong>
            </p>
          </div>
        )}

        {/* Finished state */}
        {session.status === "finished" && (
          <div className="mb-6 text-center p-4 bg-gradient-to-r from-yellow-500/20 to-orange-500/20 rounded-2xl border border-yellow-500/30">
            <p className="text-yellow-300 font-bold text-lg">{t.gameOver}</p>
          </div>
        )}

        {/* BINGO button — always visible during playing, state-driven */}
        {session.status === "playing" && !claimedBingo && (
          <div className="mb-4">
            {hasBingo ? (
              <button
                onClick={handleClaimBingo}
                disabled={claiming}
                className="w-full py-5 bg-gradient-to-r from-yellow-400 via-orange-500 to-yellow-400 text-white font-black text-3xl rounded-2xl shadow-2xl animate-bounce border-4 border-yellow-300 hover:scale-105 transition-transform disabled:opacity-70"
              >
                {claiming ? "..." : t.claimBingo}
              </button>
            ) : hasNearBingo ? (
              <div className="w-full py-4 bg-gradient-to-r from-orange-500/30 to-red-500/30 border-2 border-orange-500 text-orange-300 font-black text-xl rounded-2xl text-center animate-pulse">
                {t.reach}
              </div>
            ) : (
              <div className="w-full py-3 bg-white/5 border border-white/10 text-white/20 font-bold text-lg rounded-2xl text-center cursor-not-allowed select-none">
                BINGO
              </div>
            )}
          </div>
        )}

        {/* Bingo Board */}
        <div className={`mb-4 transition-all duration-500 ${
          hasBingo ? "ring-4 ring-yellow-400 ring-offset-4 ring-offset-transparent rounded-xl" :
          hasNearBingo ? "ring-2 ring-orange-500 ring-offset-2 ring-offset-transparent rounded-xl" : ""
        }`}>
          <BingoBoard
            board={player.board}
            marked={marked}
            drawnNumbers={drawnNumbers}
            onMark={handleMark}
            disabled={session.status !== "playing"}
          />
        </div>

        {/* Drawn numbers history */}
        {drawnNumbers.length > 0 && (
          <div className="mb-4 p-4 bg-white/5 rounded-2xl border border-white/10">
            <p className="text-white/60 text-xs mb-2">
              {tr(t.drawnHistory, { n: drawnNumbers.length })}
            </p>
            <div className="flex flex-wrap gap-1">
              {drawnNumbers.map((n) => (
                <span
                  key={n}
                  className={`w-7 h-7 flex items-center justify-center text-xs font-bold rounded-full
                    ${marked.includes(n) ? "bg-green-500 text-white" : "bg-white/20 text-white/80"}
                    ${n === currentNumber ? "ring-2 ring-yellow-400" : ""}`}
                >
                  {n}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Rankings toggle */}
        <div className="mb-4">
          <button
            onClick={() => setShowRankings(!showRankings)}
            className="w-full py-2 bg-white/10 hover:bg-white/15 text-white rounded-xl transition-all flex items-center justify-center gap-2"
          >
            <span>🏆</span>
            <span>{showRankings ? t.hideRankings : t.viewRankings}</span>
            {winners.length > 0 && (
              <span className="bg-yellow-500 text-black text-xs font-bold px-2 py-0.5 rounded-full">
                {winners.length}
              </span>
            )}
          </button>
          {showRankings && (
            <div className="mt-2 p-4 bg-white/5 rounded-2xl border border-white/10">
              <Rankings
                winners={winners}
                maxWinners={session.max_winners}
                sessionCode={code}
              />
            </div>
          )}
        </div>
      </div>

      {/* Chat input — fixed at bottom */}
      <div className="fixed bottom-0 left-0 right-0 bg-black/80 backdrop-blur-md border-t border-white/10 p-3 z-20">
        <div className="max-w-2xl mx-auto flex gap-2 items-center">
          <div className="flex gap-1">
            {CHAT_COLORS.slice(0, 4).map((c, i) => (
              <button
                key={c}
                onClick={() => setColorIndex(i)}
                className={`w-5 h-5 rounded-full border-2 transition-all ${
                  colorIndex === i ? "border-white scale-125" : "border-transparent"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <form onSubmit={handleSendChat} className="flex-1 flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.chatPlaceholder}
              maxLength={100}
              className="flex-1 px-3 py-2 bg-white/10 border border-white/20 text-white rounded-xl text-sm focus:outline-none focus:border-blue-400 placeholder-white/40"
              style={{ color: CHAT_COLORS[colorIndex] }}
            />
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold transition-all"
            >
              {t.send}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
