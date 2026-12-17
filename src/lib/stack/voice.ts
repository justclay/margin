export const VOICE_TONES = [
  {
    id: "kind",
    label: "Kind",
    line: "Sound warm and specific. Say what is working before what to try next.",
  },
  {
    id: "direct",
    label: "Direct",
    line: "Be plain and specific. Skip praise that does not point at a sentence.",
  },
  {
    id: "plain",
    label: "Plain",
    line: "Use short sentences and ordinary words.",
  },
] as const;

export const VOICE_LENGTHS = [
  { id: "brief", label: "Brief", line: "One or two sentences in each margin note." },
  {
    id: "medium",
    label: "Medium",
    line: "A short note, usually two or three sentences.",
  },
  {
    id: "generous",
    label: "Generous",
    line: "A fuller note when the passage needs it. Still no lecture.",
  },
] as const;

export type VoiceTone = (typeof VOICE_TONES)[number]["id"];
export type VoiceLength = (typeof VOICE_LENGTHS)[number]["id"];

export function voiceTone(id: string) {
  return VOICE_TONES.find((tone) => tone.id === id) ?? VOICE_TONES[0];
}

export function voiceLength(id: string) {
  return VOICE_LENGTHS.find((length) => length.id === id) ?? VOICE_LENGTHS[1];
}
