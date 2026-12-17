import { splitForHighlight } from "@/lib/grading/text";

export function EssayText({ text, quotes }: { text: string; quotes: string[] }) {
  const parts = splitForHighlight(text, quotes);
  return (
    <div className="reading essay-body">
      {parts.map((part, index) =>
        part.marked ? (
          <mark key={index}>{part.text}</mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </div>
  );
}
