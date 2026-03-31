import { useEffect, useRef, useState } from "react";

type FloatingMessage = {
  id: number;
  text: string;
  color: string;
  top: number;
  duration: number;
};

type Props = {
  messages: { id: number; player_name: string; message: string; color: string }[];
};

export function NicoChat({ messages }: Props) {
  const [floating, setFloating] = useState<FloatingMessage[]>([]);
  const seenIds = useRef<Set<number>>(new Set());
  const rowHeights = useRef<number[]>(Array(8).fill(0));

  useEffect(() => {
    for (const msg of messages) {
      if (seenIds.current.has(msg.id)) continue;
      seenIds.current.add(msg.id);

      const now = Date.now();
      let bestRow = 0;
      let bestTime = rowHeights.current[0];
      for (let i = 1; i < rowHeights.current.length; i++) {
        if (rowHeights.current[i] < bestTime) {
          bestTime = rowHeights.current[i];
          bestRow = i;
        }
      }

      const duration = 6000 + Math.random() * 2000;
      rowHeights.current[bestRow] = now + duration;

      const id = msg.id;
      setFloating((prev) => [
        ...prev.slice(-30),
        {
          id,
          text: `${msg.player_name}: ${msg.message}`,
          color: msg.color,
          top: 10 + bestRow * 11,
          duration,
        },
      ]);

      setTimeout(() => {
        setFloating((prev) => prev.filter((m) => m.id !== id));
      }, duration + 500);
    }
  }, [messages]);

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden z-50"
      aria-hidden="true"
    >
      {floating.map((msg) => (
        <span
          key={msg.id}
          className="absolute whitespace-nowrap text-sm font-bold px-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
          style={{
            top: `${msg.top}%`,
            color: msg.color,
            textShadow: "1px 1px 3px rgba(0,0,0,0.9), -1px -1px 3px rgba(0,0,0,0.9)",
            animation: `nicoScroll ${msg.duration}ms linear forwards`,
          }}
        >
          {msg.text}
        </span>
      ))}
    </div>
  );
}
