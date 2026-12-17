"use client";

import { removeEssayAction } from "@/app/(app)/stacks/actions";

export function RemoveEssay({ stackId, essayId }: { stackId: string; essayId: string }) {
  return (
    <form
      action={removeEssayAction}
      onSubmit={(event) => {
        if (!window.confirm("Remove this hand-in from the stack?"))
          event.preventDefault();
      }}
    >
      <input type="hidden" name="stackId" value={stackId} />
      <input type="hidden" name="essayId" value={essayId} />
      <button className="btn btn-quiet" type="submit">
        Remove
      </button>
    </form>
  );
}
