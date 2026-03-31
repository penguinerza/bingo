type Props = {
  board: number[][];
  marked: number[];
  drawnNumbers: number[];
  onMark?: (number: number) => void;
  disabled?: boolean;
};

const HEADERS = ["B", "I", "N", "G", "O"];

export function BingoBoard({ board, marked, drawnNumbers, onMark, disabled }: Props) {
  const markedSet = new Set(marked);
  const drawnSet = new Set(drawnNumbers);

  const isMarked = (val: number) => val === 0 || markedSet.has(val);
  const isDrawn = (val: number) => val === 0 || drawnSet.has(val);

  return (
    <div className="select-none">
      <div className="grid grid-cols-5 gap-1 max-w-xs mx-auto">
        {HEADERS.map((h) => (
          <div
            key={h}
            className="aspect-square flex items-center justify-center text-xl font-black text-white bg-purple-600 rounded-lg shadow"
          >
            {h}
          </div>
        ))}
        {board.map((row, r) =>
          row.map((val, c) => {
            const marked_ = isMarked(val);
            const drawn = isDrawn(val);
            const isCenter = r === 2 && c === 2;

            return (
              <button
                key={`${r}-${c}`}
                disabled={disabled || !drawn || marked_}
                onClick={() => val !== 0 && drawn && !marked_ && onMark?.(val)}
                className={`aspect-square flex items-center justify-center text-sm font-bold rounded-lg border-2 transition-all
                  ${isCenter
                    ? "bg-yellow-400 border-yellow-300 text-yellow-900 text-xs"
                    : marked_
                    ? "bg-green-500 border-green-400 text-white scale-95 shadow-inner"
                    : drawn
                    ? "bg-blue-500 border-blue-400 text-white hover:bg-blue-400 cursor-pointer shadow-md"
                    : "bg-white/10 border-white/20 text-white/60 cursor-default"
                  }`}
              >
                {isCenter ? "★FREE★" : val}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
