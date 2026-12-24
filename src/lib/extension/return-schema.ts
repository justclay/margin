import { z } from "zod";

export const returnStatusSchema = z.object({
  submissionId: z.string().uuid(),
  status: z.enum(["returning", "returned", "error"]),
  error: z.string().trim().max(2000).optional().nullable(),
  httpStatus: z.number().int().optional().nullable(),
  postedGrade: z.number().optional().nullable(),
  withPdf: z.boolean().optional(),
});

export const returnQueueQuerySchema = z.object({
  canvasDomain: z.string().trim().min(1).max(255),
  courseId: z.string().trim().min(1).max(64),
  assignmentId: z.string().trim().min(1).max(64),
  retryFailed: z.boolean().optional(),
  includeReturned: z.boolean().optional(),
});
