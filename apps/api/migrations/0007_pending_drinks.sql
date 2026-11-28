-- #14, D-37, D-38: pending drinks from quick-add, live Open Food Facts imports, and the API's own
-- catalog numbers. ADD COLUMN only: no table is rebuilt. (`drinks.status` gains 'pending' in the
-- Drizzle schema only; SQLite has no CHECK on it.)
CREATE TABLE `off_misses` (
	`gtin` text PRIMARY KEY NOT NULL,
	`reason` text NOT NULL,
	`checked_at` text NOT NULL
);
--> statement-breakpoint
-- API-assigned catalog numbers start at 10001 (the pipeline stays below 10000) and never repeat.
ALTER TABLE `catalog_meta` ADD `next_catalog_number` integer DEFAULT 10001 NOT NULL;--> statement-breakpoint
UPDATE `catalog_meta` SET `next_catalog_number` = max(10001, coalesce((SELECT max(`catalog_number`) + 1 FROM `drinks`), 10001));--> statement-breakpoint
ALTER TABLE `submissions` ADD `drink_id` text REFERENCES drinks(id) ON DELETE SET NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `submissions_new_drink_idx` ON `submissions` (`drink_id`) WHERE "submissions"."type" = 'newDrink';
