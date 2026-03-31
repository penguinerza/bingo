import { useState } from "react";
import { useLang, LangSwitcher } from "../i18n";

export function Home() {
  const { t } = useLang();
  const prefilledCode = new URLSearchParams(window.location.search).get("code")?.toUpperCase() ?? "";

  // If arriving via share link and device already joined this session, go straight in
  if (prefilledCode) {
    const saved = localStorage.getItem(`bingo_session_${prefilledCode}`);
    if (saved) {
      window.location.href = `/session/${prefilledCode}?token=${saved}`;
    }
  }

  const [tab, setTab] = useState<"join" | "create">("join");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const handleJoin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      const data = new FormData(e.currentTarget);
      const res = await fetch("/api/join", { method: "POST", body: data });
      const json = await res.json();
      if (json.error) {
        setJoinError(json.error);
        return;
      }
      localStorage.setItem(`bingo_session_${json.code}`, json.token);
      window.location.href = `/session/${json.code}?token=${json.token}`;
    } catch {
      setJoinError(t.errorJoin);
    } finally {
      setJoining(false);
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const data = new FormData(e.currentTarget);
      const res = await fetch("/api/create-session", { method: "POST", body: data });
      const json = await res.json();
      if (json.error) {
        setCreateError(json.error);
        return;
      }
      window.location.href = `/host/${json.code}?token=${json.token}`;
    } catch {
      setCreateError(t.errorCreate);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8 relative">
          <div className="absolute right-0 top-0 z-10">
            <LangSwitcher />
          </div>
          <h1 className="text-6xl font-black text-white tracking-wider drop-shadow-lg">
            🎱 {t.title}
          </h1>
          <p className="text-blue-300 mt-2">{t.subtitle}</p>
        </div>

        {/* Card */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 shadow-2xl border border-white/20">
          {/* Tabs */}
          <div className="flex rounded-xl overflow-hidden mb-6 bg-black/20">
            <button
              onClick={() => setTab("join")}
              className={`flex-1 py-2.5 text-sm font-semibold transition-all ${
                tab === "join" ? "bg-blue-500 text-white" : "text-blue-300 hover:text-white"
              }`}
            >
              {t.tabJoin}
            </button>
            <button
              onClick={() => setTab("create")}
              className={`flex-1 py-2.5 text-sm font-semibold transition-all ${
                tab === "create" ? "bg-purple-500 text-white" : "text-purple-300 hover:text-white"
              }`}
            >
              {t.tabCreate}
            </button>
          </div>

          {tab === "join" ? (
            <>
              {joinError && (
                <div className="mb-4 p-3 bg-red-500/20 border border-red-500/40 rounded-lg text-red-300 text-sm">
                  {joinError}
                </div>
              )}
              <form onSubmit={handleJoin} className="space-y-4">
                <div>
                  <label className="block text-sm text-blue-200 mb-1">{t.labelCode}</label>
                  <input
                    name="code"
                    defaultValue={prefilledCode}
                    placeholder={t.placeholderCode}
                    maxLength={6}
                    required
                    autoFocus={!!prefilledCode}
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 uppercase tracking-widest text-center text-xl font-bold focus:outline-none focus:border-blue-400"
                  />
                </div>
                <div>
                  <label className="block text-sm text-blue-200 mb-1">{t.labelName}</label>
                  <input
                    name="playerName"
                    placeholder={t.placeholderName}
                    maxLength={20}
                    required
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 focus:outline-none focus:border-blue-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={joining}
                  className="w-full py-3 bg-blue-500 hover:bg-blue-400 text-white font-bold rounded-xl transition-all disabled:opacity-50 text-lg"
                >
                  {joining ? "..." : t.btnJoin}
                </button>
              </form>
            </>
          ) : (
            <>
              {createError && (
                <div className="mb-4 p-3 bg-red-500/20 border border-red-500/40 rounded-lg text-red-300 text-sm">
                  {createError}
                </div>
              )}
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-sm text-purple-200 mb-1">
                    {t.labelMaxWinners}
                  </label>
                  <input
                    name="maxWinners"
                    type="number"
                    defaultValue={3}
                    min={1}
                    max={10}
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white focus:outline-none focus:border-purple-400"
                  />
                  <p className="text-xs text-purple-300/60 mt-1">{t.hintMaxWinners}</p>
                </div>
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full py-3 bg-purple-500 hover:bg-purple-400 text-white font-bold rounded-xl transition-all disabled:opacity-50 text-lg"
                >
                  {creating ? "..." : t.btnCreate}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-blue-400/60 text-xs mt-4">{t.footer}</p>
      </div>
    </div>
  );
}
