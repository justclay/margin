"use client";

import { useActionState } from "react";
import { createStackAction, type FormState } from "@/app/(app)/stacks/actions";
import { VOICE_LENGTHS, VOICE_TONES } from "@/lib/stack/voice";

const initial: FormState = { error: "", warning: "" };

export function NewStackForm({
  rubrics,
  hasGemini,
  nameVeilDefault,
}: {
  rubrics: { id: string; name: string }[];
  hasGemini: boolean;
  nameVeilDefault: boolean;
}) {
  const [state, action, pending] = useActionState(createStackAction, initial);
  return (
    <form action={action} className="narrow">
      {state.error ? (
        <p className="banner" role="alert">
          {state.error}
        </p>
      ) : null}
      <label className="field">
        <span>Assignment title</span>
        <input name="title" required maxLength={180} />
      </label>
      <label className="field">
        <span>Prompt or instructions</span>
        <textarea name="prompt" rows={5} placeholder="Optional" />
      </label>
      <label className="field">
        <span>Rubric from the shelf</span>
        <select name="rubricId" defaultValue="">
          <option value="">Choose a rubric</option>
          {rubrics.map((rubric) => (
            <option key={rubric.id} value={rubric.id}>
              {rubric.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Or upload a rubric</span>
        <input
          name="rubricFile"
          type="file"
          accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,text/plain,image/jpeg,image/png,image/webp"
        />
        <span className="hint">
          {hasGemini
            ? "Margin reads the file, then asks you to check the criteria before the stack uses them."
            : "Uploading a rubric needs GEMINI_API_KEY. You can still choose one from the shelf."}
        </span>
      </label>
      <div className="pair">
        <label className="field">
          <span>Voice</span>
          <select name="voiceTone" defaultValue="kind">
            {VOICE_TONES.map((tone) => (
              <option key={tone.id} value={tone.id}>
                {tone.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Length</span>
          <select name="voiceLength" defaultValue="medium">
            {VOICE_LENGTHS.map((length) => (
              <option key={length.id} value={length.id}>
                {length.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="check-row">
        <input type="checkbox" name="nameVeil" defaultChecked={nameVeilDefault} />
        <span>
          Name veil
          <span className="hint" style={{ display: "block" }}>
            Student names stay in Margin. The model sees [Student] instead.
          </span>
        </span>
      </label>
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Starting the stack…" : "Create stack"}
      </button>
    </form>
  );
}
