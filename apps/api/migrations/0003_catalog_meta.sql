CREATE TABLE `catalog_meta` (
	`id` integer PRIMARY KEY NOT NULL,
	`catalog_id` text NOT NULL,
	CONSTRAINT "catalog_meta_single_row" CHECK("catalog_meta"."id" = 1)
);
--> statement-breakpoint
-- Hand-added: the id is set once, here, so every database gets its own (D-22 addendum).
INSERT INTO `catalog_meta` (`id`, `catalog_id`) VALUES (1, lower(hex(randomblob(16))));
