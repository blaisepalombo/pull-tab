-- D-33: guessed rarity tiers are gone; only factual tags remain. Plain ALTERs, so the drinks
-- table (and its D-22 change-log triggers and foreign keys) is not rebuilt.
DROP TABLE `rarity_reviews`;--> statement-breakpoint
ALTER TABLE `drinks` DROP COLUMN `rarity`;--> statement-breakpoint
ALTER TABLE `drinks` ADD `limited_edition` integer DEFAULT false NOT NULL;
