import { useLang, tr } from "../i18n";

type Winner = {
  id: number;
  player_name: string;
  rank: number;
  achieved_at: number;
};

const MEDALS = ["🥇", "🥈", "🥉"];
const RANK_COLORS = [
  "from-yellow-500 to-yellow-600",
  "from-gray-400 to-gray-500",
  "from-orange-600 to-orange-700",
];

type Props = {
  winners: Winner[];
  maxWinners: number;
  sessionCode?: string;
  showExport?: boolean;
  hostToken?: string;
};

export function Rankings({ winners, maxWinners, sessionCode, showExport, hostToken }: Props) {
  const { lang, t } = useLang();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-white font-bold text-lg">
          {tr(t.rankingsTitle, { n: winners.length, max: maxWinners })}
        </h3>
        {showExport && winners.length > 0 && sessionCode && hostToken && (
          <a
            href={`/api/export/${sessionCode}?token=${hostToken}`}
            className="px-3 py-1 bg-green-600 hover:bg-green-500 text-white text-xs rounded-lg transition-all"
          >
            Export CSV
          </a>
        )}
      </div>

      {winners.length === 0 ? (
        <p className="text-white/50 text-sm text-center py-4">{t.noWinners}</p>
      ) : (
        winners.map((w) => (
          <div
            key={w.id}
            className={`flex items-center gap-3 p-3 rounded-xl bg-gradient-to-r ${
              RANK_COLORS[w.rank - 1] || "from-blue-600 to-blue-700"
            } shadow-lg`}
          >
            <span className="text-2xl">{MEDALS[w.rank - 1] || `#${w.rank}`}</span>
            <div className="flex-1">
              <p className="text-white font-bold">{w.player_name}</p>
              <p className="text-white/70 text-xs">
                {new Date(w.achieved_at * 1000).toLocaleTimeString(
                  lang === "ja" ? "ja-JP" : "en-US"
                )}
              </p>
            </div>
            <span className="text-white/80 text-sm font-semibold">#{w.rank}</span>
          </div>
        ))
      )}

      {Array.from({ length: showExport ? 0 : Math.max(0, maxWinners - winners.length) }, (_, i) => (
        <div
          key={`empty-${i}`}
          className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10"
        >
          <span className="text-2xl opacity-30">
            {MEDALS[winners.length + i] || `#${winners.length + i + 1}`}
          </span>
          <p className="text-white/30 text-sm">{t.waitingSlot}</p>
        </div>
      ))}
    </div>
  );
}
