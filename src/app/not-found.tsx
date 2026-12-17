import Link from "next/link";

export default function NotFound() {
  return (
    <main className="signin">
      <div className="signin-card">
        <h1 className="page-title">That page isn’t on the desk</h1>
        <p className="page-lead">The link may be old, or the page was never here.</p>
        <p>
          <Link href="/">Back to the desk</Link>
        </p>
      </div>
    </main>
  );
}
