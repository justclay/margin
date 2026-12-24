import { highlightEssay } from "@/lib/review/highlight";

export function EssaySheet({ text, quotes }: { text: string; quotes: string[] }) {
  const pieces = highlightEssay(text, quotes);
  return (
    <article className="essay-sheet reading">
      {pieces.map((piece, index) =>
        piece.marked ? (
          <mark key={index} data-anchor={piece.ids.join(" ")}>
            {piece.text}
          </mark>
        ) : (
          <span key={index}>{piece.text}</span>
        ),
      )}
    </article>
  );
}
