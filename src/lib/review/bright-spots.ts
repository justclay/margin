export type BrightSpotSource = {
  essayId: string;
  studentName: string;
  marks: {
    criterionName: string;
    finalMark: number | null;
    max: number;
    evidenceQuotes: string[];
  }[];
  notes: {
    text: string;
    anchoredPassage: string | null;
  }[];
};

export type BrightSpot = {
  essayId: string;
  studentName: string;
  quote: string;
  note: string | null;
  criterionName: string | null;
};

const POSITIVE =
  /\b(clear|strong|specific|careful|precise|thoughtful|vivid|honest|steady|well|sharp|generous|exact)\b/i;

export function selectBrightSpots(essays: BrightSpotSource[], limit = 3): BrightSpot[] {
  const ranked = essays
    .flatMap((essay) => spotsFromEssay(essay))
    .sort((a, b) => b.score - a.score || a.studentName.localeCompare(b.studentName));

  const picked: BrightSpot[] = [];
  const usedEssays = new Set<string>();
  const usedQuotes = new Set<string>();

  for (const spot of ranked) {
    if (picked.length >= limit) break;
    const key = spot.quote.toLowerCase();
    if (usedQuotes.has(key)) continue;
    if (usedEssays.has(spot.essayId) && picked.length < Math.min(limit, essays.length)) {
      continue;
    }
    picked.push({
      essayId: spot.essayId,
      studentName: spot.studentName,
      quote: spot.quote,
      note: spot.note,
      criterionName: spot.criterionName,
    });
    usedEssays.add(spot.essayId);
    usedQuotes.add(key);
  }

  if (picked.length < Math.min(limit, 2)) {
    for (const spot of ranked) {
      if (picked.length >= limit) break;
      const key = spot.quote.toLowerCase();
      if (usedQuotes.has(key)) continue;
      picked.push({
        essayId: spot.essayId,
        studentName: spot.studentName,
        quote: spot.quote,
        note: spot.note,
        criterionName: spot.criterionName,
      });
      usedQuotes.add(key);
    }
  }

  return picked;
}

function spotsFromEssay(essay: BrightSpotSource): (BrightSpot & { score: number })[] {
  const spots: (BrightSpot & { score: number })[] = [];
  for (const mark of essay.marks) {
    if (mark.finalMark == null || mark.max <= 0) continue;
    const ratio = mark.finalMark / mark.max;
    if (ratio < 0.66) continue;
    for (const quote of mark.evidenceQuotes) {
      const trimmed = quote.trim();
      if (trimmed.length < 24) continue;
      const note =
        essay.notes.find(
          (item) =>
            item.anchoredPassage &&
            trimmed.includes(item.anchoredPassage.trim().slice(0, 40)),
        )?.text ??
        essay.notes.find((item) => POSITIVE.test(item.text))?.text ??
        null;
      spots.push({
        essayId: essay.essayId,
        studentName: essay.studentName,
        quote: trimmed,
        note,
        criterionName: mark.criterionName,
        score: ratio * 10 + Math.min(trimmed.length, 180) / 40 + (note ? 1 : 0),
      });
    }
  }

  if (spots.length === 0) {
    for (const note of essay.notes) {
      const passage = note.anchoredPassage?.trim() ?? "";
      if (passage.length < 24 || !POSITIVE.test(note.text)) continue;
      spots.push({
        essayId: essay.essayId,
        studentName: essay.studentName,
        quote: passage,
        note: note.text,
        criterionName: null,
        score: 6,
      });
    }
  }
  return spots;
}
