"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="narrow">
      <h1 className="page-title">Something snagged</h1>
      <p className="page-lead">
        The desk couldn’t open that page. Work already on the shelf is still there.
      </p>
      <button className="btn" type="button" onClick={() => reset()}>
        Try again
      </button>
    </div>
  );
}
