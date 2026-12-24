import { z } from "zod";

const attachmentSchema = z.object({
  filename: z.string().trim().min(1).max(240),
  mime: z.string().trim().max(160).optional().default(""),
  bytesBase64: z.string().optional(),
  size: z.number().int().nonnegative().optional(),
  empty: z.boolean().optional(),
});

const ratingSchema = z.object({
  id: z.union([z.string(), z.number()]).optional().nullable(),
  description: z.string().optional().nullable(),
  long_description: z.string().optional().nullable(),
  longDescription: z.string().optional().nullable(),
  points: z.number().optional().nullable(),
});

const criterionSchema = z.object({
  id: z.union([z.string(), z.number()]).optional().nullable(),
  description: z.string().optional().nullable(),
  long_description: z.string().optional().nullable(),
  longDescription: z.string().optional().nullable(),
  points: z.number().optional().nullable(),
  ratings: z.array(ratingSchema).optional().nullable(),
});

export const pullRequestSchema = z.object({
  canvasDomain: z.string().trim().min(1).max(255),
  course: z.object({
    id: z.union([z.string(), z.number()]),
    name: z.string().trim().min(1).max(500),
    term: z.string().trim().max(200).optional().nullable(),
  }),
  assignment: z.object({
    id: z.union([z.string(), z.number()]),
    title: z.string().trim().min(1).max(500),
    description: z.string().optional().nullable(),
    pointsPossible: z.number().optional().nullable(),
    points_possible: z.number().optional().nullable(),
    gradingType: z.string().trim().max(32).optional().nullable(),
    grading_type: z.string().trim().max(32).optional().nullable(),
    postingPolicy: z.string().trim().max(32).optional().nullable(),
    post_manually: z.boolean().optional().nullable(),
  }),
  rubric: z
    .object({
      id: z.union([z.string(), z.number()]).optional().nullable(),
      title: z.string().optional().nullable(),
      name: z.string().optional().nullable(),
      points_possible: z.number().optional().nullable(),
      criteria: z.array(criterionSchema).optional().nullable(),
      data: z.array(criterionSchema).optional().nullable(),
    })
    .optional()
    .nullable(),
  submissions: z
    .array(
      z.object({
        canvasUserId: z.union([z.string(), z.number()]),
        canvasSubmissionId: z.union([z.string(), z.number()]).optional().nullable(),
        studentName: z.string().trim().min(1).max(300),
        submissionType: z.string().trim().max(64).optional().nullable(),
        submission_type: z.string().trim().max(64).optional().nullable(),
        attempt: z.number().int().optional().nullable(),
        submittedAt: z.string().optional().nullable(),
        submitted_at: z.string().optional().nullable(),
        body: z.string().optional().nullable(),
        url: z.string().optional().nullable(),
        previewUrl: z.string().optional().nullable(),
        workflowState: z.string().optional().nullable(),
        workflow_state: z.string().optional().nullable(),
        missing: z.boolean().optional(),
        late: z.boolean().optional(),
        attachments: z.array(attachmentSchema).max(12).optional(),
        googleDocUrl: z.string().optional().nullable(),
        exportedText: z.string().optional().nullable(),
      }),
    )
    .max(500),
});

export type PullRequest = z.infer<typeof pullRequestSchema>;
export type PullSubmission = PullRequest["submissions"][number];
export type PullAttachment = NonNullable<PullSubmission["attachments"]>[number];

export const pairRequestSchema = z.object({
  code: z.string().trim().min(1).max(32),
  label: z.string().trim().max(200).optional().default("Chrome"),
});
