-- D-39: posts are shared logs (#13). Hand-checked: users.share_logs goes with DROP COLUMN, never a
-- table rebuild (DROP TABLE users would cascade-delete every child table on D1). reports was never
-- written to before this, so it is dropped and recreated against posts.
DROP TABLE `reports`;--> statement-breakpoint
ALTER TABLE `users` DROP COLUMN `share_logs`;--> statement-breakpoint
CREATE TABLE `post_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`r2_key` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`bytes` integer NOT NULL,
	`source` text NOT NULL,
	`author` text NOT NULL,
	`license` text NOT NULL,
	`source_url` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `post_photos_r2_key_unique` ON `post_photos` (`r2_key`);--> statement-breakpoint
CREATE INDEX `post_photos_user_idx` ON `post_photos` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`sighting_id` text NOT NULL,
	`drink_id` text NOT NULL,
	`note` text,
	`photo_id` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sighting_id`) REFERENCES `sightings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`photo_id`) REFERENCES `post_photos`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "posts_note_len" CHECK("posts"."note" IS NULL OR length("posts"."note") <= 200)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `posts_sighting_id_unique` ON `posts` (`sighting_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `posts_photo_id_unique` ON `posts` (`photo_id`);--> statement-breakpoint
CREATE INDEX `posts_created_idx` ON `posts` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `posts_user_drink_idx` ON `posts` (`user_id`,`drink_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`reporter_id` text NOT NULL,
	`post_id` text NOT NULL,
	`target` text NOT NULL,
	`reason` text NOT NULL,
	`comment` text,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reports_once_idx` ON `reports` (`reporter_id`,`post_id`,`target`);--> statement-breakpoint
CREATE INDEX `reports_status_idx` ON `reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `reports_post_idx` ON `reports` (`post_id`);