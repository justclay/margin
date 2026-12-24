import type { BrightSpot } from "@/lib/review/bright-spots";

export function BrightSpots({ spots }: { spots: BrightSpot[] }) {
  if (spots.length === 0) return null;
  return (
    <section className="bright-spots">
      <p className="kicker">Bright spots</p>
      <h2>Moments worth bringing to class</h2>
      <ul>
        {spots.map((spot) => (
          <li key={`${spot.essayId}-${spot.quote.slice(0, 24)}`}>
            <p className="quiet">{spot.studentName}</p>
            <blockquote className="reading">“{spot.quote}”</blockquote>
            {spot.note ? <p>{spot.note}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
