export type LevelDescription = {
  label: string;
  points: number;
  description: string;
};

export type CriterionDraft = {
  id?: string;
  name: string;
  points: number;
  weight: number | null;
  levels: LevelDescription[];
};

export type RubricPayload = {
  id?: string;
  name: string;
  assignmentTitle?: string;
  stackId?: string;
  criteria: CriterionDraft[];
};

export type PreparedRubric =
  | { kind: "text"; text: string; filename: string }
  | { kind: "file"; filename: string; mimeType: string; data: Buffer };
