ALTER TABLE `assignments` ADD `paused_submission_id` varchar(36);--> statement-breakpoint
ALTER TABLE `assignments` ADD `paused_at` datetime(3);--> statement-breakpoint
ALTER TABLE `settings` ADD `reading_size` varchar(32) DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `reading_font` varchar(32) DEFAULT 'serif' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `break_nudges` boolean DEFAULT false NOT NULL;