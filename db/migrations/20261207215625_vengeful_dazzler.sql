CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`r2_key` text NOT NULL,
	`mime` text NOT NULL,
	`bytes` integer NOT NULL,
	`alt_text` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
