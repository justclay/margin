import { randomUUID } from "node:crypto";
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  customType,
  datetime,
  double,
  index,
  int,
  mediumtext,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import type { LevelDescription } from "@/lib/rubric/types";

// MySQL has no uuid type. Ids are generated in the app and stored as varchar(36).
function primaryId() {
  return varchar("id", { length: 36 })
    .primaryKey()
    .$defaultFn(() => randomUUID());
}

function uuid(name: string) {
  return varchar(name, { length: 36 });
}

// DATETIME has no zone. Values are UTC: the driver writes UTC, and the default is UTC_TIMESTAMP.
function at(name: string) {
  return datetime(name, { mode: "date", fsp: 3 });
}

function stamp(name: string) {
  return at(name)
    .notNull()
    .default(sql`(utc_timestamp(3))`);
}

// Parse on the way out so MariaDB (where JSON is a longtext alias) and MySQL both return objects.
const jsonColumn = customType<{ data: unknown; driverData: unknown }>({
  dataType() {
    return "json";
  },
  toDriver(value: unknown) {
    return JSON.stringify(value);
  },
  fromDriver(value: unknown) {
    if (typeof value === "string") return JSON.parse(value) as unknown;
    if (value instanceof Uint8Array) {
      return JSON.parse(new TextDecoder().decode(value)) as unknown;
    }
    return value;
  },
});

const emptyJsonArray = sql`(json_array())`;

export const users = mysqlTable(
  "users",
  {
    id: primaryId(),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    role: varchar("role", { length: 32 }).notNull(),
    theme: varchar("theme", { length: 32 }),
    createdAt: stamp("created_at"),
    updatedAt: stamp("updated_at"),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: primaryId(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: at("expires_at").notNull(),
    lastSeenAt: at("last_seen_at").notNull(),
    userAgent: text("user_agent"),
    ip: varchar("ip", { length: 64 }),
    createdAt: stamp("created_at"),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

export const loginAttempts = mysqlTable(
  "login_attempts",
  {
    id: primaryId(),
    email: varchar("email", { length: 320 }).notNull(),
    ip: varchar("ip", { length: 64 }).notNull(),
    succeeded: boolean("succeeded").notNull(),
    createdAt: stamp("created_at"),
  },
  (table) => [
    index("login_attempts_email_created_idx").on(table.email, table.createdAt),
    index("login_attempts_ip_created_idx").on(table.ip, table.createdAt),
  ],
);

export const classes = mysqlTable(
  "classes",
  {
    id: primaryId(),
    canvasDomain: varchar("canvas_domain", { length: 255 }),
    canvasCourseId: varchar("canvas_course_id", { length: 255 }),
    name: text("name").notNull(),
    term: text("term"),
    lastPulledAt: at("last_pulled_at"),
    createdAt: stamp("created_at"),
  },
  (table) => [
    uniqueIndex("classes_canvas_course_unique").on(
      table.canvasDomain,
      table.canvasCourseId,
    ),
  ],
);

export const rubrics = mysqlTable(
  "rubrics",
  {
    id: primaryId(),
    name: text("name").notNull(),
    source: varchar("source", { length: 32 }).notNull(),
    scale: varchar("scale", { length: 32 }).notNull().default("points"),
    status: varchar("status", { length: 32 }).notNull().default("ready"),
    isLocked: boolean("is_locked").notNull().default(false),
    fileKey: text("file_key"),
    fileName: text("file_name"),
    fileMime: text("file_mime"),
    pendingAssignmentTitle: text("pending_assignment_title"),
    canvasDomain: varchar("canvas_domain", { length: 255 }),
    canvasRubricId: varchar("canvas_rubric_id", { length: 64 }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at"),
    updatedAt: stamp("updated_at"),
  },
  (table) => [
    index("rubrics_source_idx").on(table.source),
    index("rubrics_status_idx").on(table.status),
    index("rubrics_canvas_rubric_idx").on(table.canvasDomain, table.canvasRubricId),
  ],
);

export const criteria = mysqlTable(
  "criteria",
  {
    id: primaryId(),
    rubricId: uuid("rubric_id")
      .notNull()
      .references(() => rubrics.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    points: double("points").notNull(),
    levelDescriptions: jsonColumn("level_descriptions")
      .$type<LevelDescription[]>()
      .notNull(),
    weight: double("weight"),
    sortOrder: int("sort_order").notNull(),
    canvasCriterionId: varchar("canvas_criterion_id", { length: 64 }),
  },
  (table) => [index("criteria_rubric_id_idx").on(table.rubricId)],
);

// An assignment may point at three rubrics. Grading later uses Canvas, then the uploaded file, then the shelf.
export const assignments = mysqlTable(
  "assignments",
  {
    id: primaryId(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "set null" }),
    canvasDomain: varchar("canvas_domain", { length: 255 }),
    canvasCourseId: varchar("canvas_course_id", { length: 255 }),
    canvasAssignmentId: varchar("canvas_assignment_id", { length: 255 }),
    canvasSourceRubricId: varchar("canvas_source_rubric_id", { length: 64 }),
    pointsPossible: double("points_possible"),
    gradingType: varchar("grading_type", { length: 32 }),
    lastPulledAt: at("last_pulled_at"),
    canvasPostManually: boolean("canvas_post_manually"),
    title: text("title").notNull(),
    prompt: mediumtext("prompt"),
    canvasRubricId: uuid("canvas_rubric_id").references(() => rubrics.id, {
      onDelete: "set null",
    }),
    uploadedRubricId: uuid("uploaded_rubric_id").references(() => rubrics.id, {
      onDelete: "set null",
    }),
    shelfRubricId: uuid("shelf_rubric_id").references(() => rubrics.id, {
      onDelete: "set null",
    }),
    postingPolicy: varchar("posting_policy", { length: 32 }).notNull().default("hold"),
    voiceTone: varchar("voice_tone", { length: 32 }).notNull().default("kind"),
    voiceLength: varchar("voice_length", { length: 32 }).notNull().default("medium"),
    nameVeil: boolean("name_veil").notNull().default(true),
    pausedSubmissionId: uuid("paused_submission_id"),
    pausedAt: at("paused_at"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at"),
    updatedAt: stamp("updated_at"),
  },
  (table) => [
    index("assignments_class_id_idx").on(table.classId),
    uniqueIndex("assignments_canvas_assignment_unique").on(
      table.canvasDomain,
      table.canvasAssignmentId,
    ),
  ],
);

export const submissions = mysqlTable(
  "submissions",
  {
    id: primaryId(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    canvasUserId: varchar("canvas_user_id", { length: 64 }),
    canvasSubmissionId: varchar("canvas_submission_id", { length: 64 }),
    canvasSubmittedAt: at("canvas_submitted_at"),
    canvasAttempt: int("canvas_attempt"),
    pullFlag: varchar("pull_flag", { length: 64 }),
    pullFlagDetail: text("pull_flag_detail"),
    lastPulledAt: at("last_pulled_at"),
    studentName: text("student_name").notNull(),
    essayText: mediumtext("essay_text"),
    sourceType: varchar("source_type", { length: 32 }).notNull(),
    intake: varchar("intake", { length: 32 }).notNull().default("paste"),
    fileKey: text("file_key"),
    fileName: text("file_name"),
    fileMime: varchar("file_mime", { length: 160 }),
    pageLabel: varchar("page_label", { length: 64 }),
    fairCopy: mediumtext("fair_copy"),
    fairCopyState: varchar("fair_copy_state", { length: 32 })
      .notNull()
      .default("not_needed"),
    intakeNote: text("intake_note"),
    overallNote: mediumtext("overall_note"),
    confidence: double("confidence"),
    secondLook: boolean("second_look").notNull().default(false),
    secondLookReason: text("second_look_reason"),
    gradingError: text("grading_error"),
    signedOffAt: at("signed_off_at"),
    returnStatus: varchar("return_status", { length: 32 })
      .notNull()
      .default("not_returned"),
    returnedAt: at("returned_at"),
    returnError: text("return_error"),
    returnedGrade: double("returned_grade"),
    returnAttempts: int("return_attempts").notNull().default(0),
    returnedWithPdf: boolean("returned_with_pdf").notNull().default(false),
    returnIncludePdf: boolean("return_include_pdf").notNull().default(false),
    status: varchar("status", { length: 32 }).notNull().default("received"),
    createdAt: stamp("created_at"),
    updatedAt: stamp("updated_at"),
  },
  (table) => [
    index("submissions_assignment_id_idx").on(table.assignmentId),
    index("submissions_canvas_user_idx").on(table.assignmentId, table.canvasUserId),
  ],
);

export const grades = mysqlTable(
  "grades",
  {
    id: primaryId(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    criterionId: uuid("criterion_id")
      .notNull()
      .references(() => criteria.id),
    aiMark: double("ai_mark"),
    finalMark: double("final_mark"),
    evidenceQuotes: jsonColumn("evidence_quotes")
      .$type<string[]>()
      .notNull()
      .default(emptyJsonArray),
    confidence: double("confidence"),
    signedOff: boolean("signed_off").notNull().default(false),
    createdAt: stamp("created_at"),
    updatedAt: stamp("updated_at"),
  },
  (table) => [
    uniqueIndex("grades_submission_criterion_unique").on(
      table.submissionId,
      table.criterionId,
    ),
    index("grades_criterion_id_idx").on(table.criterionId),
  ],
);

export const comments = mysqlTable(
  "comments",
  {
    id: primaryId(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    criterionId: uuid("criterion_id").references(() => criteria.id, {
      onDelete: "set null",
    }),
    text: mediumtext("text").notNull(),
    anchoredPassage: mediumtext("anchored_passage"),
    author: varchar("author", { length: 32 }).notNull(),
    createdAt: stamp("created_at"),
    updatedAt: stamp("updated_at"),
  },
  (table) => [index("comments_submission_id_idx").on(table.submissionId)],
);

export const feedbackBank = mysqlTable("feedback_bank", {
  id: primaryId(),
  phrase: text("phrase").notNull(),
  tags: jsonColumn("tags").$type<string[]>().notNull().default(emptyJsonArray),
  createdAt: stamp("created_at"),
  updatedAt: stamp("updated_at"),
});

export const aiRuns = mysqlTable(
  "ai_runs",
  {
    id: primaryId(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: varchar("kind", { length: 64 }).notNull(),
    model: varchar("model", { length: 128 }).notNull(),
    tokensIn: int("tokens_in").notNull().default(0),
    tokensOut: int("tokens_out").notNull().default(0),
    cost: double("cost").notNull().default(0),
    durationMs: int("duration_ms").notNull().default(0),
    status: varchar("status", { length: 32 }).notNull().default("ok"),
    error: text("error"),
    assignmentId: uuid("assignment_id").references(() => assignments.id, {
      onDelete: "set null",
    }),
    submissionId: uuid("submission_id").references(() => submissions.id, {
      onDelete: "set null",
    }),
    createdAt: stamp("created_at"),
  },
  (table) => [
    index("ai_runs_created_at_idx").on(table.createdAt),
    index("ai_runs_assignment_id_idx").on(table.assignmentId),
    index("ai_runs_submission_id_idx").on(table.submissionId),
  ],
);

export const settings = mysqlTable("settings", {
  id: varchar("id", { length: 64 }).primaryKey(),
  provider: varchar("provider", { length: 32 }).notNull(),
  model: varchar("model", { length: 128 }).notNull(),
  voice: text("voice").notNull(),
  spendingAlertUsd: double("spending_alert_usd"),
  nameVeil: boolean("name_veil").notNull().default(true),
  canvasDomain: varchar("canvas_domain", { length: 255 }).notNull(),
  canvasExtraDomains: jsonColumn("canvas_extra_domains")
    .$type<string[]>()
    .notNull()
    .default(emptyJsonArray),
  readingSize: varchar("reading_size", { length: 32 }).notNull().default("standard"),
  readingFont: varchar("reading_font", { length: 32 }).notNull().default("serif"),
  breakNudges: boolean("break_nudges").notNull().default(false),
  updatedAt: stamp("updated_at"),
});

export const deviceTokens = mysqlTable(
  "device_tokens",
  {
    id: primaryId(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    label: varchar("label", { length: 200 }).notNull(),
    approvedAt: at("approved_at"),
    lastUsedAt: at("last_used_at"),
    revokedAt: at("revoked_at"),
    createdAt: stamp("created_at"),
  },
  (table) => [
    uniqueIndex("device_tokens_token_hash_unique").on(table.tokenHash),
    index("device_tokens_user_id_idx").on(table.userId),
  ],
);

export const extensionPairingCodes = mysqlTable(
  "extension_pairing_codes",
  {
    id: primaryId(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    label: varchar("label", { length: 200 }).notNull(),
    expiresAt: at("expires_at").notNull(),
    usedAt: at("used_at"),
    createdAt: stamp("created_at"),
  },
  (table) => [
    uniqueIndex("extension_pairing_codes_code_hash_unique").on(table.codeHash),
    index("extension_pairing_codes_user_id_idx").on(table.userId),
  ],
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
  extensionPairingCodes,
  usersRelations,
  sessionsRelations,
  rubricsRelations,
  criteriaRelations,
};
