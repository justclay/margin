import type { CriterionDraft } from "@/lib/rubric/types";

export const STARTER_RUBRIC_NAME = "Utah grades 11–12 writing";

export const STARTER_CRITERIA: CriterionDraft[] = [
  {
    name: "Claim and evidence",
    points: 6,
    weight: null,
    levels: [
      {
        label: "Strong",
        points: 6,
        description:
          "The claim is specific and stays put. Evidence is relevant and enough to carry it. A real counterclaim, when the prompt needs one, is named and answered.",
      },
      {
        label: "Capable",
        points: 4,
        description:
          "The claim is clear. Most of the evidence fits. A counterclaim is thin, late, or only partly answered.",
      },
      {
        label: "Still forming",
        points: 2,
        description:
          "The claim is broad or shifts. Evidence is sparse, loosely tied, or left without a connection.",
      },
      {
        label: "Not yet",
        points: 1,
        description:
          "A reader has to guess the position, or the evidence does not belong to the claim.",
      },
    ],
  },
  {
    name: "Organization",
    points: 4,
    weight: null,
    levels: [
      {
        label: "Strong",
        points: 4,
        description:
          "The opening sets up the line of thought. Each paragraph has a job. The ending follows from the argument.",
      },
      {
        label: "Capable",
        points: 3,
        description:
          "The order makes sense. A few transitions are abrupt, or the ending restates more than it closes.",
      },
      {
        label: "Still forming",
        points: 2,
        description:
          "The piece has parts, but a reader has to rebuild the order. Paragraphs mix jobs.",
      },
      {
        label: "Not yet",
        points: 1,
        description: "The writing is a run of points with no visible shape.",
      },
    ],
  },
  {
    name: "Development and analysis",
    points: 4,
    weight: null,
    levels: [
      {
        label: "Strong",
        points: 4,
        description:
          "The writer explains how the evidence supports the claim. The commentary could not be pasted onto a different essay and still work.",
      },
      {
        label: "Capable",
        points: 3,
        description:
          "Analysis is present and mostly specific. A few pieces of evidence are summarized and left there.",
      },
      {
        label: "Still forming",
        points: 2,
        description:
          "The essay leans on summary or general statements. The because is thin.",
      },
      {
        label: "Not yet",
        points: 1,
        description:
          "Evidence, if any, is dropped in without an explanation of what it shows.",
      },
    ],
  },
  {
    name: "Style and word choice",
    points: 3,
    weight: null,
    levels: [
      {
        label: "Strong",
        points: 3,
        description:
          "Sentences are readable and varied. Words are precise for the subject. The tone stays steady and serious without sounding stiff.",
      },
      {
        label: "Capable",
        points: 2,
        description:
          "The writing is clear. Some sentences bunch up, or a few words are vague where a precise one would help.",
      },
      {
        label: "Still forming",
        points: 1,
        description:
          "The tone wobbles, or the wording is so general that the idea blurs. Some sentences are hard to get through.",
      },
      {
        label: "Not yet",
        points: 0,
        description:
          "Wording gets in the way often enough that the line of thought breaks.",
      },
    ],
  },
  {
    name: "Conventions",
    points: 3,
    weight: null,
    levels: [
      {
        label: "Strong",
        points: 3,
        description:
          "Grammar, spelling, and punctuation are steady. A reader stays with the meaning.",
      },
      {
        label: "Capable",
        points: 2,
        description:
          "A few errors appear, and they do not cloud the claim or the evidence.",
      },
      {
        label: "Still forming",
        points: 1,
        description:
          "Errors are frequent enough that a reader slows down or has to reread.",
      },
      {
        label: "Not yet",
        points: 0,
        description: "Errors make sentences hard to trust or hard to parse.",
      },
    ],
  },
];
