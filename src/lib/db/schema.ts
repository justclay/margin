import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { LevelDescription } from "@/lib/rubric/types";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    role: text("role").notNull(),
    theme: text("theme"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    ip: text("ip").notNull(),
    succeeded: boolean("succeeded").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("login_attempts_email_created_idx").on(table.email, table.createdAt),
    index("login_attempts_ip_created_idx").on(table.ip, table.createdAt),
  ],
);

export const classes = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    canvasCourseId: text("canvas_course_id"),
    name: text("name").notNull(),
    term: text("term"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("classes_canvas_course_id_unique").on(table.canvasCourseId)],
);

export const rubrics = pgTable(
  "rubrics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    source: text("source").notNull(),
    scale: text("scale").notNull().default("points"),
    status: text("status").notNull().default("ready"),
    isLocked: boolean("is_locked").notNull().default(false),
    fileKey: text("file_key"),
    fileName: text("file_name"),
    fileMime: text("file_mime"),
    pendingAssignmentTitle: text("pending_assignment_title"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("rubrics_source_idx").on(table.source),
    index("rubrics_status_idx").on(table.status),
  ],
);

export const criteria = pgTable(
  "criteria",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rubricId: uuid("rubric_id")
      .notNull()
      .references(() => rubrics.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    points: real("points").notNull(),
    levelDescriptions: jsonb("level_descriptions").$type<LevelDescription[]>().notNull(),
    weight: real("weight"),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [index("criteria_rubric_id_idx").on(table.rubricId)],
);

// An assignment may point at three rubrics. Grading later uses Canvas, then the uploaded file, then the shelf.
export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "set null" }),
    canvasAssignmentId: text("canvas_assignment_id"),
    title: text("title").notNull(),
    prompt: text("prompt"),
    canvasRubricId: uuid("canvas_rubric_id").references(() => rubrics.id, {
      onDelete: "set null",
    }),
    uploadedRubricId: uuid("uploaded_rubric_id").references(() => rubrics.id, {
      onDelete: "set null",
    }),
    shelfRubricId: uuid("shelf_rubric_id").references(() => rubrics.id, {
      onDelete: "set null",
    }),
    postingPolicy: text("posting_policy").notNull().default("hold"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("assignments_class_id_idx").on(table.classId)],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    canvasUserId: text("canvas_user_id"),
    studentName: text("student_name").notNull(),
    essayText: text("essay_text"),
    sourceType: text("source_type").notNull(),
    fileKey: text("file_key"),
    status: text("status").notNull().default("received"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("submissions_assignment_id_idx").on(table.assignmentId)],
);

export const grades = pgTable(
  "grades",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    criterionId: uuid("criterion_id")
      .notNull()
      .references(() => criteria.id),
    aiMark: real("ai_mark"),
    finalMark: real("final_mark"),
    evidenceQuotes: jsonb("evidence_quotes")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    confidence: real("confidence"),
    signedOff: boolean("signed_off").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("grades_submission_criterion_unique").on(
      table.submissionId,
      table.criterionId,
    ),
    index("grades_criterion_id_idx").on(table.criterionId),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    criterionId: uuid("criterion_id").references(() => criteria.id, {
      onDelete: "set null",
    }),
    text: text("text").notNull(),
    anchoredPassage: text("anchored_passage"),
    author: text("author").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("comments_submission_id_idx").on(table.submissionId)],
);

export const feedbackBank = pgTable("feedback_bank", {
  id: uuid("id").primaryKey().defaultRandom(),
  phrase: text("phrase").notNull(),
  tags: jsonb("tags")
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const aiRuns = pgTable(
  "ai_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    model: text("model").notNull(),
    tokensIn: integer("tokens_in").notNull().default(0),
    tokensOut: integer("tokens_out").notNull().default(0),
    cost: real("cost").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ai_runs_created_at_idx").on(table.createdAt)],
);

export const settings = pgTable("settings", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  voice: text("voice").notNull(),
  spendingAlertUsd: real("spending_alert_usd"),
  nameVeil: boolean("name_veil").notNull().default(true),
  canvasDomain: text("canvas_domain").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const deviceTokens = pgTable(
  "device_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    label: text("label").notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("device_tokens_token_hash_unique").on(table.tokenHash)],
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  rubrics: many(rubrics),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const rubricsRelations = relations(rubrics, ({ many, one }) => ({
  criteria: many(criteria),
  author: one(users, { fields: [rubrics.createdBy], references: [users.id] }),
}));

export const criteriaRelations = relations(criteria, ({ one }) => ({
  rubric: one(rubrics, { fields: [criteria.rubricId], references: [rubrics.id] }),
}));

export const schema = {
  users,
  sessions,
  loginAttempts,
  classes,
  rubrics,
  criteria,
  assignments,
  submissions,
  grades,
  comments,
  feedbackBank,
  aiRuns,
  settings,
  deviceTokens,
  usersRelations,
  sessionsRelations,
  rubricsRelations,
  criteriaRelations,
};
