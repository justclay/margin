ALTER TABLE `ai_runs` ADD `status` varchar(32) DEFAULT 'ok' NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_runs` ADD `assignment_id` varchar(36);--> statement-breakpoint
ALTER TABLE `ai_runs` ADD `submission_id` varchar(36);--> statement-breakpoint
ALTER TABLE `assignments` ADD `voice_tone` varchar(32) DEFAULT 'kind' NOT NULL;--> statement-breakpoint
ALTER TABLE `assignments` ADD `voice_length` varchar(32) DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE `assignments` ADD `name_veil` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `assignments` ADD `created_by` varchar(36);--> statement-breakpoint
ALTER TABLE `comments` ADD `updated_at` datetime(3) DEFAULT (utc_timestamp(3)) NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `intake` varchar(32) DEFAULT 'paste' NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `file_name` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `file_mime` varchar(160);--> statement-breakpoint
ALTER TABLE `submissions` ADD `page_label` varchar(64);--> statement-breakpoint
ALTER TABLE `submissions` ADD `fair_copy` mediumtext;--> statement-breakpoint
ALTER TABLE `submissions` ADD `fair_copy_state` varchar(32) DEFAULT 'not_needed' NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `intake_note` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `overall_note` mediumtext;--> statement-breakpoint
ALTER TABLE `submissions` ADD `confidence` double;--> statement-breakpoint
ALTER TABLE `submissions` ADD `second_look` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `second_look_reason` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `grading_error` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `signed_off_at` datetime(3);--> statement-breakpoint
ALTER TABLE `ai_runs` ADD CONSTRAINT `ai_runs_assignment_id_assignments_id_fk` FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ai_runs` ADD CONSTRAINT `ai_runs_submission_id_submissions_id_fk` FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `assignments` ADD CONSTRAINT `assignments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `ai_runs_assignment_id_idx` ON `ai_runs` (`assignment_id`);--> statement-breakpoint
CREATE INDEX `ai_runs_submission_id_idx` ON `ai_runs` (`submission_id`);