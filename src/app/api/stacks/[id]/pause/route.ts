import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { pauseConfirmation } from "@/lib/review/pause";
import { getStack, pauseStack } from "@/lib/stack/store";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in again to save your spot." },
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
  const body = (await request.json().catch(() => null)) as { essayId?: string } | null;
  const essayId = body?.essayId ?? "";
  if (!z.uuid().safeParse(essayId).success) {
    return NextResponse.json({ error: "Choose the essay you are on." }, { status: 400 });
  }
  const saved = await pauseStack(id, essayId);
  if (!saved.ok) {
    return NextResponse.json({ error: saved.error }, { status: 400 });
  }
  const stack = await getStack(id);
  const essays =
    stack?.essays.map((essay) => ({
      id: essay.id,
      studentName: essay.studentName,
      status: essay.status,
      secondLook: essay.secondLook,
    })) ?? [];
  return NextResponse.json({
    ok: true,
    message: pauseConfirmation({ essays, currentId: essayId }),
  });
}
