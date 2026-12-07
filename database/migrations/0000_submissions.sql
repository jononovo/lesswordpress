CREATE TABLE `submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text,
	`form_type` text NOT NULL,
	`page_path` text,
	`payload` text NOT NULL,
	`contact_email` text,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` integer NOT NULL,
	`user_agent` text,
	`referer` text,
	`ip_hash` text
);
