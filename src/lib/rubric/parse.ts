import { AiError, type AiClient, type AiRunRecord } from "@/lib/ai/types";
import { toRun } from "@/lib/ai/gemini";
import { parseRubricModelJson, type ParsedRubric } from "@/lib/rubric/schema";
import type { PreparedRubric } from "@/lib/rubric/types";
import { safeErrorMessage } from "@/lib/errors";

const SYSTEM_PROMPT = `You turn a teacher's rubric into structured JSON for a private essay desk called Margin.
Read only the rubric in the message. Do not invent criteria that are not in the source.
Keep the point values that are printed. If the source has no point values, give each criterion 4 points and write four levels scored 4, 3, 2, and 1.
Order levels from the strongest score to the weakest.
Use plain words a high school teacher would recognize. Keep the source's criterion names when they exist.
Return JSON only, with this shape:
{"name": string, "criteria": [{"name": string, "points": number, "levels": [{"label": string, "points": number, "description": string}]}]}
The points field on a criterion is the maximum score for that line.`;

export class RubricReadError extends Error {
  runs: AiRunRecord[];
  constructor(message: string, runs: AiRunRecord[]) {
    super(message);
    this.name = "RubricReadError";
    this.runs = runs;
  }
}

function userParts(source: PreparedRubric, hintName: string | undefined, extra: string) {
  const intro = [
    hintName ? `The teacher suggested this name: ${hintName}` : "",
    `File name: ${source.filename}`,
    extra,
  ]
    .filter(Boolean)
    .join("\n");

  if (source.kind === "text") {
    const text =
      source.text.length > 50_000
        ? `${source.text.slice(0, 50_000)}\n\n[The file was shortened.]`
        : source.text;
    return [{ type: "text" as const, text: `${intro}\n\n--- rubric ---\n${text}` }];
  }
  return [
    {
      type: "text" as const,
      text: `${intro}\n\nThe rubric is in the attached file. Read the whole page, including any handwritten marks that are part of the rubric.`,
    },
    { type: "inline" as const, mimeType: source.mimeType, data: source.data },
  ];
}

export async function interpretRubric(
  ai: AiClient,
  source: PreparedRubric,
  hintName?: string,
): Promise<{ rubric: ParsedRubric; runs: AiRunRecord[] }> {
  const runs: AiRunRecord[] = [];
  let correction = "";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ai.generate({
        system: SYSTEM_PROMPT,
        json: true,
        parts: userParts(source, hintName, correction),
      });
      const parsed = parseRubricModelJson(response.text);
      if (parsed.ok) {
        runs.push(toRun(response, null));
        const name = hintName?.trim() || parsed.rubric.name;
        return { rubric: { ...parsed.rubric, name }, runs };
      }
      runs.push(toRun(response, parsed.error));
      correction = `The previous JSON did not fit.\n${parsed.error}\nPrevious output:\n${response.text.slice(0, 4000)}`;
    } catch (error) {
      if (error instanceof AiError) {
        runs.push(error.run);
        if (error.overloaded) throw new RubricReadError(error.message, runs);
      } else {
        runs.push({
          kind: "rubric_parse",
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

  throw new RubricReadError(
    "Margin couldn’t turn that file into criteria. Try a clearer photo or PDF, or write the rubric by hand.",
    runs,
  );
}
