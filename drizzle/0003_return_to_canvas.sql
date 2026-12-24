ALTER TABLE `assignments` ADD `canvas_post_manually` boolean;--> statement-breakpoint
ALTER TABLE `submissions` ADD `return_status` varchar(32) DEFAULT 'not_returned' NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `returned_at` datetime(3);--> statement-breakpoint
ALTER TABLE `submissions` ADD `return_error` text;--> statement-breakpoint
ALTER TABLE `submissions` ADD `returned_grade` double;--> statement-breakpoint
ALTER TABLE `submissions` ADD `return_attempts` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `returned_with_pdf` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `submissions` ADD `return_include_pdf` boolean DEFAULT false NOT NULL;