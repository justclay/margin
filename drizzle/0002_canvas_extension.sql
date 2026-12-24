CREATE TABLE `extension_pairing_codes` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`code_hash` varchar(128) NOT NULL,
	`label` varchar(200) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`used_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT (utc_timestamp(3)),
	CONSTRAINT `extension_pairing_codes_id` PRIMARY KEY(`id`),
	CONSTRAINT `extension_pairing_codes_code_hash_unique` UNIQUE(`code_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `classes` DROP INDEX `classes_canvas_course_id_unique`;--> statement-breakpoint
ALTER TABLE `assignments` ADD `canvas_domain` varchar(255);--> statement-breakpoint
ALTER TABLE `assignments` ADD `canvas_course_id` varchar(255);--> statement-breakpoint
ALTER TABLE `assignments` ADD `canvas_source_rubric_id` varchar(64);--> statement-breakpoint
ALTER TABLE `assignments` ADD `points_possible` double;--> statement-breakpoint
ALTER TABLE `assignments` ADD `grading_type` varchar(32);--> statement-breakpoint
ALTER TABLE `assignments` ADD `last_pulled_at` datetime(3);--> statement-breakpoint
ALTER TABLE `classes` ADD `canvas_domain` varchar(255);--> statement-breakpoint
ALTER TABLE `classes` ADD `last_pulled_at` datetime(3);--> statement-breakpoint
ALTER TABLE `criteria` ADD `canvas_criterion_id` varchar(64);--> statement-breakpoint
ALTER TABLE `device_tokens` ADD `last_used_at` datetime(3);--> statement-breakpoint
ALTER TABLE `rubrics` ADD `canvas_domain` varchar(255);--> statement-breakpoint
ALTER TABLE `rubrics` ADD `canvas_rubric_id` varchar(64);--> statement-breakpoint
ALTER TABLE `settings` ADD `canvas_extra_domains` json DEFAULT (json_array()) NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `canvas_submission_id` varchar(64);--> statement-breakpoint
ALTER TABLE `submissions` ADD `canvas_submitted_at` datetime(3);--> statement-breakpoint
ALTER TABLE `submissions` ADD `canvas_attempt` int;--> statement-breakpoint
ALTER TABLE `submissions` ADD `pull_flag` varchar(64);--> statement-breakpoint
ALTER TABLE `submissions` ADD `pull_flag_detail` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `last_pulled_at` datetime(3);--> statement-breakpoint
ALTER TABLE `assignments` ADD CONSTRAINT `assignments_canvas_assignment_unique` UNIQUE(`canvas_domain`,`canvas_assignment_id`);--> statement-breakpoint
ALTER TABLE `classes` ADD CONSTRAINT `classes_canvas_course_unique` UNIQUE(`canvas_domain`,`canvas_course_id`);--> statement-breakpoint
ALTER TABLE `extension_pairing_codes` ADD CONSTRAINT `extension_pairing_codes_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `extension_pairing_codes_user_id_idx` ON `extension_pairing_codes` (`user_id`);--> statement-breakpoint
CREATE INDEX `device_tokens_user_id_idx` ON `device_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `rubrics_canvas_rubric_idx` ON `rubrics` (`canvas_domain`,`canvas_rubric_id`);--> statement-breakpoint
CREATE INDEX `submissions_canvas_user_idx` ON `submissions` (`assignment_id`,`canvas_user_id`);