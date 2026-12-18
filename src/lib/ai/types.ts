export type AiPart =
  { type: "text"; text: string } | { type: "inline"; mimeType: string; data: Buffer };

export type AiRequest = {
  system: string;
  parts: AiPart[];
  json?: boolean;
  kind?: string;
};

export type AiResponse = {
  text: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  durationMs: number;
};

export type AiRunRecord = {
  kind: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  durationMs: number;
  error: string | null;
  status?: "ok" | "error";
  assignmentId?: string | null;
  submissionId?: string | null;
};

export interface AiClient {
  generate(request: AiRequest): Promise<AiResponse>;
}

export class AiError extends Error {
  run: AiRunRecord;
  overloaded: boolean;
  constructor(message: string, run: AiRunRecord, overloaded = false) {
    super(message);
    this.name = "AiError";
    this.run = run;
    this.overloaded = overloaded;
  }
}
