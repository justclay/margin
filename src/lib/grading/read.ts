import { AiError, type AiClient, type AiRunRecord } from "@/lib/ai/types";
import { toRun } from "@/lib/ai/gemini";
import {
  parseGradeJson,
  type CriterionGuide,
  type CriterionMark,
} from "@/lib/grading/schema";
import { safeErrorMessage } from "@/lib/errors";

const KIND = "essay_grade";

export class EssayReadError extends Error {
  runs: AiRunRecord[];
  constructor(message: string, runs: AiRunRecord[]) {
    super(message);
    this.name = "EssayReadError";
    this.runs = runs;
  }
}

function systemPrompt(voice: string): string {
  return `You are reading one student essay for a private high-school desk called Margin.
${voice}
Mark only the criteria you are given. Use each line's point maximum. Do not invent a rubric.
Evidence quotes must be copied from the essay, long enough to find again (a clause or sentence), and must not be paraphrased.
Confidence is a number from 0 to 1: how sure you are that the mark fits.
Return JSON only:
{"criteria":[{"criterionId": string, "mark": number, "confidence": number, "evidence": string[], "note": string}]}
The note is one or two sentences a teacher might write in the margin. It should name what is working or what is missing. Do not address the student by name.`;
}

function userText(
  guide: CriterionGuide[],
  essay: string,
  prompt: string | null,
  correction: string,
): string {
  const lines = guide
    .map((line) => {
      const levels = line.levels
        .map((level) => `${level.points} — ${level.label}: ${level.description}`)
        .join("\n");
      return `id: ${line.id}\nname: ${line.name}\nmax: ${line.points}\n${levels}`;
    })
    .join("\n\n");
  const body =
    essay.length > 60_000
      ? `${essay.slice(0, 60_000)}\n\n[The essay was shortened.]`
      : essay;
  return [
    prompt ? `Assignment prompt:\n${prompt}` : "",
    "Criteria:",
    lines,
    "Essay:",
    body,
    correction,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function readEssay(
  ai: AiClient,
  input: { guide: CriterionGuide[]; essay: string; prompt: string | null; voice: string },
): Promise<{ marks: CriterionMark[]; runs: AiRunRecord[] }> {
  const runs: AiRunRecord[] = [];
  let correction = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ai.generate({
        system: systemPrompt(input.voice),
        json: true,
        parts: [
          {
            type: "text",
            text: userText(input.guide, input.essay, input.prompt, correction),
          },
        ],
      });
      const parsed = parseGradeJson(response.text, input.guide, input.essay);
      if (parsed.ok) {
        runs.push(toRun(response, null, KIND));
        return { marks: parsed.marks, runs };
      }
      runs.push(toRun(response, parsed.error, KIND));
      correction = `The previous JSON did not fit.\n${parsed.error}\nPrevious output:\n${response.text.slice(0, 4000)}`;
    } catch (error) {
      if (error instanceof AiError) runs.push({ ...error.run, kind: KIND });
      else {
        runs.push({
          kind: KIND,
          model: "unknown",
          tokensIn: 0,
          tokensOut: 0,
          cost: 0,
          durationMs: 0,
          error: safeErrorMessage(error),
        });
      }
      break;
    }
  }
  throw new EssayReadError(
    "Margin couldn’t read that essay. You can still write the marks yourself.",
    runs,
  );
}
