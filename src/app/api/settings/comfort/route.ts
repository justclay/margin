import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { saveComfortSettings } from "@/lib/review/desk";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in again to save this choice." },
      { status: 401 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    readingSize?: string;
    readingFont?: string;
    breakNudges?: boolean;
  } | null;
  const comfort = await saveComfortSettings(body ?? {});
  return NextResponse.json({ ok: true, comfort });
}
