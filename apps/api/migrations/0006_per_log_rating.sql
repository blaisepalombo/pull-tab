-- D-35: a rating (and note) belongs to each log, not to the drink. Hand-edited from the generated
-- file: the new sightings columns are added in place, each drink's old collection rating and notes
-- move onto that user's most recent log of the drink, then collection is rebuilt without them
-- (SQLite can't drop a column a CHECK constraint uses). Notes saved with no rating are not
-- carried over: a log's note is shown only beside its rating (D-35), so it would be unreachable.
ALTER TABLE `sightings` ADD `rating` integer CONSTRAINT `sightings_rating_range` CHECK (`rating` IS NULL OR `rating` BETWEEN 1 AND 5);--> statement-breakpoint
ALTER TABLE `sightings` ADD `note` text;--> statement-breakpoint
ALTER TABLE `sightings` ADD `rated_at` text;--> statement-breakpoint
UPDATE `sightings`
SET `rating` = c.`rating`, `note` = c.`notes`, `rated_at` = c.`updated_at`
FROM `collection` AS c
WHERE `sightings`.`user_id` = c.`user_id`
  AND `sightings`.`drink_id` = c.`drink_id`
  AND c.`rating` IS NOT NULL
  AND `sightings`.`id` = (
    SELECT s2.`id` FROM `sightings` AS s2
    WHERE s2.`user_id` = c.`user_id` AND s2.`drink_id` = c.`drink_id`
    ORDER BY s2.`seen_at` DESC, s2.`id` DESC
    LIMIT 1
  );--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_collection` (
	`user_id` text NOT NULL,
	`drink_id` text NOT NULL,
	`first_logged_at` text NOT NULL,
	`first_variant_gtin` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `drink_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
INSERT INTO `__new_collection`("user_id", "drink_id", "first_logged_at", "first_variant_gtin", "updated_at") SELECT "user_id", "drink_id", "first_logged_at", "first_variant_gtin", "updated_at" FROM `collection`;--> statement-breakpoint
DROP TABLE `collection`;--> statement-breakpoint
ALTER TABLE `__new_collection` RENAME TO `collection`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `collection_user_first_logged_idx` ON `collection` (`user_id`,`first_logged_at`,`drink_id`);--> statement-breakpoint
CREATE INDEX `collection_user_updated_idx` ON `collection` (`user_id`,`updated_at`,`drink_id`);
