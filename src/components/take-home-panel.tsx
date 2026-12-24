export function TakeHomePanel({
  stackId,
  signedOff,
  essays,
}: {
  stackId: string;
  signedOff: { id: string; studentName: string }[];
  essays: number;
}) {
  return (
    <section className="panel" style={{ marginTop: "1.2rem" }}>
      <p className="kicker">Take home</p>
      <h2>Download this stack</h2>
      <p className="quiet">
        Gradebook files, unbranded feedback PDFs, and a JSON backup stay on this desk.
        Nothing here is posted to Canvas.
      </p>
      <div className="page-actions" style={{ marginTop: "0.8rem" }}>
        <a className="btn" href={`/api/stacks/${stackId}/take-home/gradebook.csv`}>
          Canvas gradebook CSV
        </a>
        <a className="btn btn-quiet" href={`/api/stacks/${stackId}/take-home/scores.csv`}>
          Score sheet CSV
        </a>
        <a
          className="btn btn-quiet"
          href={`/api/stacks/${stackId}/take-home/backup.json`}
        >
          JSON backup
        </a>
        {signedOff.length > 0 ? (
          <a
            className="btn btn-quiet"
            href={`/api/stacks/${stackId}/take-home/feedback.zip`}
          >
            Feedback PDFs
          </a>
        ) : null}
      </div>
      {signedOff.length > 0 ? (
        <ul className="note-list" style={{ marginTop: "0.9rem" }}>
          {signedOff.map((essay) => (
            <li key={essay.id}>
              <a
                href={`/api/stacks/${stackId}/take-home/feedback.pdf?essayId=${essay.id}`}
              >
                {essay.studentName} feedback PDF
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">
          {essays === 0
            ? "Add essays before taking work home."
            : "Sign off an essay to download its feedback PDF."}
        </p>
      )}
      <p className="hint">
        PDF filenames use the student name, such as avery-cole-feedback.pdf. The files
        carry no Margin header or footer.
      </p>
    </section>
  );
}
