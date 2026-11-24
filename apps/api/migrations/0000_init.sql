CREATE TABLE `auth_identities` (
	`provider` text NOT NULL,
	`subject` text NOT NULL,
	`user_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`provider`, `subject`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `auth_identities_user_idx` ON `auth_identities` (`user_id`);--> statement-breakpoint
CREATE TABLE `badges` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `badges_key_unique` ON `badges` (`key`);--> statement-breakpoint
CREATE TABLE `brands` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`country` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `brands_slug_unique` ON `brands` (`slug`);--> statement-breakpoint
CREATE TABLE `catalog_changes` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`deleted` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `catalog_changes_entity_idx` ON `catalog_changes` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `collection` (
	`user_id` text NOT NULL,
	`drink_id` text NOT NULL,
	`first_logged_at` text NOT NULL,
	`first_variant_gtin` text NOT NULL,
	`rating` integer,
	`notes` text,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `drink_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "collection_rating_range" CHECK("collection"."rating" IS NULL OR "collection"."rating" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE INDEX `collection_user_first_logged_idx` ON `collection` (`user_id`,`first_logged_at`,`drink_id`);--> statement-breakpoint
CREATE INDEX `collection_user_updated_idx` ON `collection` (`user_id`,`updated_at`,`drink_id`);--> statement-breakpoint
CREATE TABLE `drink_regions` (
	`drink_id` text NOT NULL,
	`region` text NOT NULL,
	PRIMARY KEY(`drink_id`, `region`),
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `drink_regions_region_idx` ON `drink_regions` (`region`);--> statement-breakpoint
CREATE TABLE `drinks` (
	`id` text PRIMARY KEY NOT NULL,
	`catalog_number` integer NOT NULL,
	`brand_id` text NOT NULL,
	`line` text,
	`flavor` text NOT NULL,
	`sugar_free` integer DEFAULT false NOT NULL,
	`rarity` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`color_primary` text NOT NULL,
	`color_secondary` text NOT NULL,
	`color_accent` text NOT NULL,
	`image_url` text,
	`image_source` text,
	`image_author` text,
	`image_license` text,
	`image_source_url` text,
	`image_quality` real,
	`first_logged_by_user_id` text,
	`first_logged_by_name` text,
	`photo_credit_user_id` text,
	`photo_credit_name` text,
	`source` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`brand_id`) REFERENCES `brands`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`first_logged_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`photo_credit_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "drinks_image_complete" CHECK(("drinks"."image_url" IS NULL AND "drinks"."image_source" IS NULL AND "drinks"."image_author" IS NULL AND "drinks"."image_license" IS NULL AND "drinks"."image_quality" IS NULL)
        OR ("drinks"."image_url" IS NOT NULL AND "drinks"."image_source" IS NOT NULL AND "drinks"."image_author" IS NOT NULL AND "drinks"."image_license" IS NOT NULL AND "drinks"."image_quality" IS NOT NULL)),
	CONSTRAINT "drinks_first_logged_named" CHECK("drinks"."first_logged_by_user_id" IS NULL OR "drinks"."first_logged_by_name" IS NOT NULL),
	CONSTRAINT "drinks_photo_credit_named" CHECK("drinks"."photo_credit_user_id" IS NULL OR "drinks"."photo_credit_name" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `drinks_catalog_number_unique` ON `drinks` (`catalog_number`);--> statement-breakpoint
CREATE INDEX `drinks_brand_idx` ON `drinks` (`brand_id`);--> statement-breakpoint
CREATE TABLE `rarity_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`drink_id` text NOT NULL,
	`pass` text NOT NULL,
	`from_rarity` text,
	`to_rarity` text NOT NULL,
	`reasoning` text NOT NULL,
	`reviewer` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `rarity_reviews_drink_idx` ON `rarity_reviews` (`drink_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `refresh_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`family_id` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`revoked_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `refresh_tokens_family_idx` ON `refresh_tokens` (`family_id`);--> statement-breakpoint
CREATE INDEX `refresh_tokens_user_idx` ON `refresh_tokens` (`user_id`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`reporter_id` text NOT NULL,
	`sighting_id` text NOT NULL,
	`reason` text NOT NULL,
	`comment` text,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sighting_id`) REFERENCES `sightings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reports_status_idx` ON `reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `reports_sighting_idx` ON `reports` (`sighting_id`);--> statement-breakpoint
CREATE TABLE `sightings` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`drink_id` text NOT NULL,
	`gtin` text NOT NULL,
	`seen_at` text NOT NULL,
	`geohash5` text,
	`client_log_id` text NOT NULL,
	`created_collection` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "sightings_geohash5_len" CHECK("sightings"."geohash5" IS NULL OR length("sightings"."geohash5") <= 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sightings_user_client_log_idx` ON `sightings` (`user_id`,`client_log_id`);--> statement-breakpoint
CREATE INDEX `sightings_user_drink_idx` ON `sightings` (`user_id`,`drink_id`,`seen_at`);--> statement-breakpoint
CREATE INDEX `sightings_seen_at_idx` ON `sightings` (`seen_at`);--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`user_id` text,
	`reviewer_id` text,
	`review_note` text,
	`created_at` text NOT NULL,
	`reviewed_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `submissions_status_idx` ON `submissions` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `submissions_user_idx` ON `submissions` (`user_id`);--> statement-breakpoint
CREATE TABLE `user_badges` (
	`user_id` text NOT NULL,
	`badge_id` text NOT NULL,
	`earned_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `badge_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`badge_id`) REFERENCES `badges`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_hides` (
	`user_id` text NOT NULL,
	`hidden_user_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `hidden_user_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`hidden_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `user_hides_hidden_idx` ON `user_hides` (`hidden_user_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`avatar_url` text,
	`region` text DEFAULT 'US' NOT NULL,
	`share_logs` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `variants` (
	`gtin` text PRIMARY KEY NOT NULL,
	`drink_id` text NOT NULL,
	`size_ml` integer NOT NULL,
	`pack_count` integer DEFAULT 1 NOT NULL,
	`country` text,
	`caffeine_mg` real,
	`sugar_g` real,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "variants_gtin14" CHECK(length("variants"."gtin") = 14)
);
--> statement-breakpoint
CREATE INDEX `variants_drink_idx` ON `variants` (`drink_id`);