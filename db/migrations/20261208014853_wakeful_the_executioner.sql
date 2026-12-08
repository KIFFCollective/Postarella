CREATE TABLE `post_parts` (
	`post_id` text NOT NULL,
	`part` integer NOT NULL,
	`body` text NOT NULL,
	`media_ids` text DEFAULT '[]' NOT NULL,
	PRIMARY KEY(`post_id`, `part`),
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `deliveries` ADD `part` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `deliveries` ADD `remote_cid` text;