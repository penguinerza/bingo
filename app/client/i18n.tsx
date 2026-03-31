import { createContext, useContext, useState, ReactNode } from "react";

export type Lang = "en" | "ja";

const translations = {
  en: {
    // Home
    title: "BINGO!",
    subtitle: "Play bingo with your friends online!",
    tabJoin: "Join",
    tabCreate: "Create Room",
    labelCode: "Room Code",
    placeholderCode: "e.g. AB3K9X",
    labelName: "Nickname",
    placeholderName: "Pick a nickname...",
    btnJoin: "Join 🎮",
    labelHostName: "Host Name",
    placeholderHostName: "Your name as host...",
    labelMaxWinners: "Number of Winners",
    hintMaxWinners: "Game ends when this many players win",
    btnCreate: "Create Room 🎯",
    errorNameTaken: "That name's taken! Try a different one 😅",
    errorJoin: "Couldn't join… give it another try!",
    errorCreate: "Couldn't create the room… try again!",
    footer: "Bingo Online • Have fun with your friends!",
    // Host
    hostPanel: "Host Panel",
    sessionCode: "Room Code",
    joinLink: "Join Link",
    copyLink: "Copy Link",
    copied: "✓ Copied!",
    shareHint: "Share this link to invite your friends!",
    hostUrlWarning: "⚠️ Keep this URL to yourself — it's your host-only access link!",
    startGame: "🚀 Start Game! ({n} players)",
    waitForPlayers: "Waiting for everyone to join…",
    currentNumber: "Current Number",
    drawnCount: "{n}/75 drawn",
    drawNumber: "🎲 Draw!",
    gameFinished: "🎊 Game Over! Thanks for playing!",
    exportCSV: "📥 Download Results (CSV)",
    playersTitle: "👥 Players ({n})",
    noPlayers: "No one's here yet…",
    markedCount: "{n} marked",
    drawnTitle: "Drawn numbers ({n}/75)",
    nearBingo: "reach!",
    // Session
    waiting: "Waiting",
    playing: "Playing",
    finished: "Finished",
    sessionLabel: "Room",
    playerLabel: "Player",
    waitingForHost: "Waiting for the host to kick things off…",
    numbersDrawn: "{n}/75 numbers drawn",
    viewRankings: "View Results",
    hideRankings: "Hide Results",
    gameOver: "🎊 Game Over! Thanks for playing!",
    chatPlaceholder: "Say something…",
    send: "Send",
    drawnHistory: "Drawn numbers ({n})",
    // Bingo
    bingo: "BINGO!!!",
    bingoAutoMsg: "Bingo! Registering your win…",
    youWon: "{medal} You got #{n}! Congrats!",
    reach: "🔥 SO CLOSE! One more to go!",
    claimBingo: "🎉 BINGO! Tap to win!",
    bingoClaimed: "✓ Bingo confirmed! 🎊",
    tutorialTitle: "How to Play",
    tutorialStep1Title: "Numbers are drawn",
    tutorialStep1Desc: "The host draws numbers one by one.",
    tutorialStep2Title: "Auto-marked for you",
    tutorialStep2Desc: "Your board is marked automatically — no need to tap!",
    tutorialStep3Title: "REACH when 4 in a row",
    tutorialStep3Desc: "The board glows orange when you're one away.",
    tutorialStep4Title: "Press BINGO when 5 in a row!",
    tutorialStep4Desc: "Hit the big button fast — first to claim wins!",
    tutorialBtn: "Got it, let's play! 🎮",
    // Rankings
    rankingsTitle: "🏆 Results ({n}/{max})",
    noWinners: "No winners yet…",
    waitingSlot: "Still waiting…",
    // Common
    loading: "Loading…",
    sessionNotFound: "Room not found",
    loadError: "Couldn't load data… try refreshing!",
    connecting: "Connecting",
    connected: "Live",
    disconnected: "Offline",
  },
  ja: {
    // Home
    title: "BINGO!",
    subtitle: "みんなとオンラインでビンゴを楽しもう！",
    tabJoin: "参加する",
    tabCreate: "ルームを作る",
    labelCode: "ルームコード",
    placeholderCode: "例: AB3K9X",
    labelName: "ニックネーム",
    placeholderName: "好きな名前を入れてね",
    btnJoin: "参加する 🎮",
    labelHostName: "ホスト名",
    placeholderHostName: "あなたの名前",
    labelMaxWinners: "当選人数",
    hintMaxWinners: "この人数が揃ったらゲーム終了だよ",
    btnCreate: "ルームを作る 🎯",
    errorNameTaken: "その名前はもう使われてるよ！別の名前にしてね 😅",
    errorJoin: "参加できなかった…もう一度試してね",
    errorCreate: "ルーム作成に失敗しちゃった…もう一度試してね",
    footer: "ビンゴオンライン • みんなで楽しもう！",
    // Host
    hostPanel: "ホスト画面",
    sessionCode: "ルームコード",
    joinLink: "参加リンク",
    copyLink: "リンクをコピー",
    copied: "✓ コピーしたよ！",
    shareHint: "このリンクをシェアして友達を招待しよう！",
    hostUrlWarning: "⚠️ このURLはホスト専用だよ — 他の人には教えないでね！",
    startGame: "🚀 ゲームスタート！（{n}人）",
    waitForPlayers: "みんなが来るのを待ってるよ！",
    currentNumber: "今の番号",
    drawnCount: "{n}/75 引いたよ",
    drawNumber: "🎲 番号を引く",
    gameFinished: "🎊 ゲーム終了！お疲れさまでした！",
    exportCSV: "📥 結果をダウンロード (CSV)",
    playersTitle: "👥 参加者（{n}人）",
    noPlayers: "まだ誰も来てないよ…",
    markedCount: "{n} マーク済み",
    drawnTitle: "引いた番号（{n}/75）",
    nearBingo: "リーチ！",
    // Session
    waiting: "待機中",
    playing: "ゲーム中",
    finished: "終了",
    sessionLabel: "ルーム",
    playerLabel: "名前",
    waitingForHost: "ホストがゲームを始めるのを待ってね…",
    numbersDrawn: "{n}/75 番号を引いたよ",
    viewRankings: "結果を見る",
    hideRankings: "結果を閉じる",
    gameOver: "🎊 ゲーム終了！お疲れさまでした！",
    chatPlaceholder: "メッセージを送ろう…",
    send: "送信",
    drawnHistory: "引いた番号（{n}個）",
    // Bingo
    bingo: "BINGO!!!",
    bingoAutoMsg: "やったー！申請中…",
    youWon: "{medal} {n}位でビンゴ！おめでとう！",
    reach: "🔥 リーチ！あと一つ！",
    claimBingo: "🎉 ビンゴー！今すぐ申請！",
    bingoClaimed: "✓ ビンゴ申請できたよ！",
    tutorialTitle: "遊び方",
    tutorialStep1Title: "番号が引かれるよ",
    tutorialStep1Desc: "ホストが一つずつ番号を引いていくよ。",
    tutorialStep2Title: "自動でマークされるよ",
    tutorialStep2Desc: "自分でタップしなくてOK！自動でマークされるよ！",
    tutorialStep3Title: "4マス揃ったらリーチ！",
    tutorialStep3Desc: "あと一つでボードがオレンジ色に光るよ。",
    tutorialStep4Title: "5マス揃ったらビンゴ申請！",
    tutorialStep4Desc: "大きなボタンを素早く押そう！早い者勝ちだよ！",
    tutorialBtn: "わかった、やってみよう！ 🎮",
    // Rankings
    rankingsTitle: "🏆 結果発表（{n}/{max}人）",
    noWinners: "まだ誰も当たってないよ",
    waitingSlot: "まだかな…",
    // Common
    loading: "読み込み中…",
    sessionNotFound: "ルームが見つからないよ",
    loadError: "データの読み込みに失敗しちゃった",
    connecting: "接続中",
    connected: "オンライン",
    disconnected: "オフライン",
  },
} as const;

export type Translations = typeof translations.en;

type LangCtx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Translations;
};

const LangContext = createContext<LangCtx>({
  lang: "en",
  setLang: () => {},
  t: translations.en,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    return (localStorage.getItem("bingo_lang") as Lang) || "en";
  });

  const setLang = (l: Lang) => {
    localStorage.setItem("bingo_lang", l);
    setLangState(l);
  };

  return (
    <LangContext.Provider value={{ lang, setLang, t: translations[lang] }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}

/** Interpolate `{key}` placeholders in a translation string. */
export function tr(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

export function LangSwitcher() {
  const { lang, setLang } = useLang();
  return (
    <div className="flex gap-1">
      {(["en", "ja"] as Lang[]).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={`px-2 py-1 text-xs rounded font-bold transition-all ${
            lang === l
              ? "bg-white text-black"
              : "bg-white/20 text-white/70 hover:bg-white/30"
          }`}
        >
          {l === "en" ? "EN" : "JP"}
        </button>
      ))}
    </div>
  );
}
