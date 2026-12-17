import { PageHeader } from "@/components/page-header";
import { StackBoard } from "@/components/stack-board";

export const metadata = { title: "Stacks" };

export default function StackPage() {
  return (
    <>
      <PageHeader
        title="Stacks"
        lead="Each stack is one assignment: the prompt, the rubric, and the essays waiting to be read."
      />
      <StackBoard />
    </>
  );
}
