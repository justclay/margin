import { PageHeader } from "@/components/page-header";

export const metadata = { title: "Stack" };

export default function StackPage() {
  return (
    <>
      <PageHeader
        title="Stack"
        lead="The stack is the pile of essays for one assignment. It is empty for now. When a class is connected, each assignment’s essays will wait here in the order you like to read them."
      />
      <section className="panel">
        <p className="kicker">This week</p>
        <h2>No essays yet</h2>
        <p className="quiet">
          The shelf is ready for rubrics. The stack, the marks, and the notes in the
          margin come after Canvas is connected.
        </p>
      </section>
    </>
  );
}
