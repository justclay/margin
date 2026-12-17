import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { gradeStackBatch } from "@/lib/grading/run";
import { safeErrorMessage } from "@/lib/errors";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in again to run First pass." },
      { status: 401 },
    );
  }
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: "That stack is not on the desk." },
      { status: 404 },
    );
  }
  try {
    const progress = await gradeStackBatch({ stackId: id, userId: user.id, limit: 2 });
    return NextResponse.json(progress);
  } catch (error) {
    console.error(safeErrorMessage(error));
    return NextResponse.json(
      { error: "First pass stopped before it could finish." },
      { status: 500 },
    );
  }
}
