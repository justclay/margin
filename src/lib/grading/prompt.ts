import type { AiRequest } from "@/lib/ai/types";
import type { GradeCriterion } from "@/lib/grading/schema";
import { pointBounds } from "@/lib/marks/sum";
import { voiceLength, voiceTone } from "@/lib/stack/voice";

export function buildFirstPassRequest(input: {
  essay: string;
  title: string;
  prompt: string | null;
  tone: string;
  length: string;
  standingVoice: string;
  criteria: GradeCriterion[];
  correction?: string;
}): AiRequest {
  const tone = voiceTone(input.tone);
  const length = voiceLength(input.length);
  const criteria = input.criteria.map((criterion) => {
    const bounds = pointBounds(criterion);
    return {
      id: criterion.id,
      name: criterion.name,
      min: bounds.min,
      max: bounds.max,
      levels: criterion.levels.map((level) => ({
        label: level.label,
        points: level.points,
        description: level.description,
      })),
    };
  });
  const user = [
    `Assignment: ${input.title}`,
    input.prompt?.trim() ? `Prompt:\n${input.prompt.trim()}` : "",
    `Voice: ${tone.label}. ${tone.line} Length: ${length.label}. ${length.line}`,
    input.standingVoice.trim()
      ? `Standing note from the teacher: ${input.standingVoice.trim()}`
      : "",
    "The writer is referred to as [Student]. Do not guess a real name.",
    "Rubric:",
    JSON.stringify(criteria),
    input.correction ?? "",
    "Essay:",
    input.essay,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    system: FIRST_PASS_SYSTEM,
    json: true,
    kind: "first_pass",
    parts: [{ type: "text", text: user }],
  };
}

const FIRST_PASS_SYSTEM = `You are the first reader on Margin, a private desk for one high school Language Arts teacher.
Score the essay with the rubric you are given. Use only that rubric's criterion ids.
Each mark is a number inside that criterion's min and max, inclusive.
Every evidence quote must be copied verbatim from the essay, including punctuation. Do not paraphrase a quote. Do not invent a sentence.
Margin notes are short remarks a teacher could leave beside a quoted passage. Follow the voice instructions.
Set secondLook to true when the essay is unfinished, off-prompt, too thin to score with confidence, or you are unsure between two levels.
confidence is a number from 0 to 1.
Return JSON only, with this shape:
{"criteria":[{"criterionId": string, "points": number, "evidence": string[], "notes": [{"passage": string, "text": string}]}], "overall": string, "confidence": number, "secondLook": boolean, "secondLookReason": string}
Include every criterion id exactly once. The passage on a note must also be copied from the essay.`;
