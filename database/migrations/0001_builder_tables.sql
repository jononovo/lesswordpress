CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_email` text NOT NULL,
	`action` text NOT NULL,
	`site_id` text,
	`target` text,
	`metadata` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `audit_log_site_id_created_at_index` ON `audit_log` (`site_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `site_domains` (
	`hostname` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `site_domains_site_id_index` ON `site_domains` (`site_id`);--> statement-breakpoint
CREATE TABLE `site_version_files` (
	`version_id` text NOT NULL,
	`file_path` text NOT NULL,
	`content_hash` text NOT NULL,
	`size` integer NOT NULL,
	PRIMARY KEY(`version_id`, `file_path`),
	FOREIGN KEY (`version_id`) REFERENCES `site_versions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `site_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `site_versions_site_id_index` ON `site_versions` (`site_id`);--> statement-breakpoint
CREATE TABLE `sites` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`live_version` text NOT NULL,
	`draft_version` text,
	`locked_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`email` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `submissions_created_at_index` ON `submissions` (`created_at`);