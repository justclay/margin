import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BrightSpots } from "@/components/bright-spots";
import { PageHeader } from "@/components/page-header";
import { loadBrightSpots } from "@/lib/review/desk";
import { finishHeadline, stackIsFinished } from "@/lib/review/finish";
import { getStack } from "@/lib/stack/store";

export const metadata = { title: "Stack finished" };

export default async function StackFinishedPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const stack = await getStack(id);
  if (!stack) notFound();
  const essays = stack.essays.map((essay) => ({ status: essay.status }));
  const spots = await loadBrightSpots(id);

  return (
    <div className="finish-screen">
      <p className="kicker">
        <Link href={`/stacks/${id}`}>{stack.title}</Link>
      </p>
      <PageHeader
        title={
          stackIsFinished(essays)
            ? finishHeadline(stack.essays.length)
            : "This stack still has essays waiting."
        }
        lead="The marks can rest. Close the laptop when you are ready."
      />
      <div className="page-actions">
        {stack.canvasAssignmentId ? (
          <Link className="btn" href={`/stacks/${id}/return`}>
            Return to Canvas
          </Link>
        ) : null}
        <a className="btn btn-quiet" href={`/api/stacks/${id}/take-home/feedback.zip`}>
          Take home
        </a>
        <Link className="btn btn-quiet" href="/">
          Back to Desk
        </Link>
      </div>
      <BrightSpots spots={spots} />
    </div>
  );
}
