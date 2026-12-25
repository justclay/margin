import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { nextUnsignedEssay } from "@/lib/review/rail";
import { stackIsFinished } from "@/lib/review/finish";
import {
  addNote,
  getSubmission,
  listStackEssays,
  removeNote,
  saveFinalMarks,
  saveOverall,
  signOffEssay,
  updateNote,
} from "@/lib/stack/store";

export async function POST(
  request: Request,
  context: { params: Promise<{ essayId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in again to save this essay." },
      { status: 401 },
    );
  }
  const { essayId } = await context.params;
  if (!z.uuid().safeParse(essayId).success) {
    return NextResponse.json(
      { error: "That essay is not on the desk." },
      { status: 404 },
    );
  }
  const essay = await getSubmission(essayId);
  if (!essay) {
    return NextResponse.json(
      { error: "That essay is not on the desk." },
      { status: 404 },
    );
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "";

  if (action === "marks") {
    const marks = Array.isArray(body?.marks)
      ? body.marks.flatMap((row) => {
          if (!row || typeof row !== "object") return [];
          const item = row as { criterionId?: unknown; finalMark?: unknown };
          const criterionId =
            typeof item.criterionId === "string" ? item.criterionId : "";
          const finalMark = Number(item.finalMark);
          if (!z.uuid().safeParse(criterionId).success || !Number.isFinite(finalMark)) {
            return [];
          }
          return [{ criterionId, finalMark }];
        })
      : [];
    const result = await saveFinalMarks({ submissionId: essayId, marks });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  }

  if (action === "overall") {
    await saveOverall(essayId, String(body?.text ?? ""));
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  }

  if (action === "add_note") {
    const criterion = typeof body?.criterionId === "string" ? body.criterionId : "";
    const result = await addNote({
      submissionId: essayId,
      text: String(body?.text ?? ""),
      passage: String(body?.passage ?? ""),
      criterionId: z.uuid().safeParse(criterion).success ? criterion : null,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  }

  if (action === "update_note") {
    const noteId = typeof body?.noteId === "string" ? body.noteId : "";
    if (!z.uuid().safeParse(noteId).success) {
      return NextResponse.json(
        { error: "That note is no longer there." },
        { status: 400 },
      );
    }
    const result = await updateNote(noteId, String(body?.text ?? ""));
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  }

  if (action === "remove_note") {
    const noteId = typeof body?.noteId === "string" ? body.noteId : "";
    if (!z.uuid().safeParse(noteId).success) {
      return NextResponse.json(
        { error: "That note is no longer there." },
        { status: 400 },
      );
    }
    await removeNote(noteId);
    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  }

  if (action === "sign_off") {
    const result = await signOffEssay(essayId);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    const essays = (await listStackEssays(essay.assignmentId)).map((row) => ({
      id: row.id,
      studentName: row.studentName,
      status: row.id === essayId ? "signed_off" : row.status,
      secondLook: row.secondLook,
    }));
    const next = nextUnsignedEssay(essays, essayId);
    return NextResponse.json({
      ok: true,
      finished: stackIsFinished(essays),
      nextEssayId: next?.id ?? null,
    });
  }

  return NextResponse.json(
    { error: "That review action is not available." },
    { status: 400 },
  );
}
