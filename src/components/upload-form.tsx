"use client";

import Link from "next/link";
import { useActionState } from "react";
import { uploadRubricAction, type UploadState } from "@/app/(app)/rubrics/actions";

const initial: UploadState = { error: "" };

export function UploadForm({ hasGemini }: { hasGemini: boolean }) {
  const [state, action, pending] = useActionState(uploadRubricAction, initial);
  return (
    <form action={action}>
      {hasGemini ? null : (
        <p className="banner">
          Margin has no reading key yet, so a file can’t be read. You can still{" "}
          <Link href="/rubrics/new">write a rubric by hand</Link>.
        </p>
      )}
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}{" "}
          {state.error.includes("by hand") ? (
            <Link href="/rubrics/new">Write it by hand</Link>
          ) : null}
        </p>
      ) : null}
      <label className="field">
        <span>Rubric file</span>
        <input
          name="file"
          type="file"
          required
          accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,text/plain,image/jpeg,image/png,image/webp,image/heic"
        />
        <span className="hint">
          PDF, Word (.docx), plain text, or a JPG, PNG, WebP, or HEIC photo. Up to 15 MB.
        </span>
      </label>
      <label className="field">
        <span>Rubric name, if you already know it</span>
        <input name="name" maxLength={160} placeholder="Optional" />
      </label>
      <label className="field">
        <span>Assignment, if this rubric belongs to one</span>
        <input name="assignmentTitle" maxLength={180} placeholder="Optional" />
      </label>
      <button className="btn" type="submit" disabled={pending || !hasGemini}>
        {pending ? "Reading the rubric…" : "Read this rubric"}
      </button>
    </form>
  );
}
