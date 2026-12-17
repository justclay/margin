CREATE TABLE `ai_runs` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`kind` varchar(64) NOT NULL,
	`model` varchar(128) NOT NULL,
	`tokens_in` int NOT NULL DEFAULT 0,
	`tokens_out` int NOT NULL DEFAULT 0,
	`cost` double NOT NULL DEFAULT 0,
	`duration_ms` int NOT NULL DEFAULT 0,
	`error` text,
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `ai_runs_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `assignments` (
	`id` varchar(36) NOT NULL,
	`class_id` varchar(36),
	`canvas_assignment_id` varchar(255),
	`title` text NOT NULL,
	`prompt` mediumtext,
	`canvas_rubric_id` varchar(36),
	`uploaded_rubric_id` varchar(36),
	`shelf_rubric_id` varchar(36),
	`posting_policy` varchar(32) NOT NULL DEFAULT 'hold',
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `assignments_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `classes` (
	`id` varchar(36) NOT NULL,
	`canvas_course_id` varchar(255),
	`name` text NOT NULL,
	`term` text,
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `classes_id` PRIMARY KEY(`id`),
	CONSTRAINT `classes_canvas_course_id_unique` UNIQUE(`canvas_course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `comments` (
	`id` varchar(36) NOT NULL,
	`submission_id` varchar(36) NOT NULL,
	`criterion_id` varchar(36),
	`text` mediumtext NOT NULL,
	`anchored_passage` mediumtext,
	`author` varchar(32) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `comments_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `criteria` (
	`id` varchar(36) NOT NULL,
	`rubric_id` varchar(36) NOT NULL,
	`name` text NOT NULL,
	`points` double NOT NULL,
	`level_descriptions` json NOT NULL,
	`weight` double,
	`sort_order` int NOT NULL,
	CONSTRAINT `criteria_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `device_tokens` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`label` varchar(200) NOT NULL,
	`approved_at` datetime(3),
	`revoked_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `device_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `device_tokens_token_hash_unique` UNIQUE(`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `feedback_bank` (
	`id` varchar(36) NOT NULL,
	`phrase` text NOT NULL,
	`tags` json NOT NULL DEFAULT (json_array()),
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `feedback_bank_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `grades` (
	`id` varchar(36) NOT NULL,
	`submission_id` varchar(36) NOT NULL,
	`criterion_id` varchar(36) NOT NULL,
	`ai_mark` double,
	`final_mark` double,
	`evidence_quotes` json NOT NULL DEFAULT (json_array()),
	`confidence` double,
	`signed_off` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `grades_id` PRIMARY KEY(`id`),
	CONSTRAINT `grades_submission_criterion_unique` UNIQUE(`submission_id`,`criterion_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` varchar(36) NOT NULL,
	`email` varchar(320) NOT NULL,
	`ip` varchar(64) NOT NULL,
	`succeeded` boolean NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `login_attempts_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `rubrics` (
	`id` varchar(36) NOT NULL,
	`name` text NOT NULL,
	`source` varchar(32) NOT NULL,
	`scale` varchar(32) NOT NULL DEFAULT 'points',
	`status` varchar(32) NOT NULL DEFAULT 'ready',
	`is_locked` boolean NOT NULL DEFAULT false,
	`file_key` text,
	`file_name` text,
	`file_mime` text,
	`pending_assignment_title` text,
	`created_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `rubrics_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`last_seen_at` datetime(3) NOT NULL,
	`user_agent` text,
	`ip` varchar(64),
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_token_hash_unique` UNIQUE(`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` varchar(64) NOT NULL,
	`provider` varchar(32) NOT NULL,
	`model` varchar(128) NOT NULL,
	`voice` text NOT NULL,
	`spending_alert_usd` double,
	`name_veil` boolean NOT NULL DEFAULT true,
	`canvas_domain` varchar(255) NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `settings_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` varchar(36) NOT NULL,
	`assignment_id` varchar(36) NOT NULL,
	`canvas_user_id` varchar(64),
	`student_name` text NOT NULL,
	`essay_text` mediumtext,
	`source_type` varchar(32) NOT NULL,
	`file_key` text,
	`status` varchar(32) NOT NULL DEFAULT 'received',
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `submissions_id` PRIMARY KEY(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(320) NOT NULL,
	`password_hash` text NOT NULL,
	`name` varchar(200) NOT NULL,
	`role` varchar(32) NOT NULL,
	`theme` varchar(32),
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE INDEX `ai_runs_created_at_idx` ON `ai_runs` (`created_at`);
--> statement-breakpoint
CREATE INDEX `assignments_class_id_idx` ON `assignments` (`class_id`);
--> statement-breakpoint
CREATE INDEX `comments_submission_id_idx` ON `comments` (`submission_id`);
--> statement-breakpoint
CREATE INDEX `criteria_rubric_id_idx` ON `criteria` (`rubric_id`);
--> statement-breakpoint
CREATE INDEX `grades_criterion_id_idx` ON `grades` (`criterion_id`);
--> statement-breakpoint
CREATE INDEX `login_attempts_email_created_idx` ON `login_attempts` (`email`,`created_at`);
--> statement-breakpoint
CREATE INDEX `login_attempts_ip_created_idx` ON `login_attempts` (`ip`,`created_at`);
--> statement-breakpoint
CREATE INDEX `rubrics_source_idx` ON `rubrics` (`source`);
--> statement-breakpoint
CREATE INDEX `rubrics_status_idx` ON `rubrics` (`status`);
--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);
--> statement-breakpoint
CREATE INDEX `submissions_assignment_id_idx` ON `submissions` (`assignment_id`);
--> statement-breakpoint
ALTER TABLE `ai_runs` ADD CONSTRAINT `ai_runs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `assignments` ADD CONSTRAINT `assignments_class_id_classes_id_fk` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `assignments` ADD CONSTRAINT `assignments_canvas_rubric_id_rubrics_id_fk` FOREIGN KEY (`canvas_rubric_id`) REFERENCES `rubrics`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `assignments` ADD CONSTRAINT `assignments_uploaded_rubric_id_rubrics_id_fk` FOREIGN KEY (`uploaded_rubric_id`) REFERENCES `rubrics`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `assignments` ADD CONSTRAINT `assignments_shelf_rubric_id_rubrics_id_fk` FOREIGN KEY (`shelf_rubric_id`) REFERENCES `rubrics`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `comments` ADD CONSTRAINT `comments_submission_id_submissions_id_fk` FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `comments` ADD CONSTRAINT `comments_criterion_id_criteria_id_fk` FOREIGN KEY (`criterion_id`) REFERENCES `criteria`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `criteria` ADD CONSTRAINT `criteria_rubric_id_rubrics_id_fk` FOREIGN KEY (`rubric_id`) REFERENCES `rubrics`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `device_tokens` ADD CONSTRAINT `device_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `grades` ADD CONSTRAINT `grades_submission_id_submissions_id_fk` FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `grades` ADD CONSTRAINT `grades_criterion_id_criteria_id_fk` FOREIGN KEY (`criterion_id`) REFERENCES `criteria`(`id`) ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `rubrics` ADD CONSTRAINT `rubrics_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `submissions` ADD CONSTRAINT `submissions_assignment_id_assignments_id_fk` FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON DELETE cascade ON UPDATE no action;
