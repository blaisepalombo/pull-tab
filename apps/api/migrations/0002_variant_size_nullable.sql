-- Variant size may be unknown: NULL, never guessed (D-30). SQLite cannot drop NOT NULL in place,
-- so the table is rebuilt; dropping it drops its D-22 change-log triggers, which are recreated below
-- exactly as in 0001_catalog_triggers.sql. Existing catalog_changes rows are untouched.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_variants` (
	`gtin` text PRIMARY KEY NOT NULL,
	`drink_id` text NOT NULL,
	`size_ml` integer,
	`pack_count` integer DEFAULT 1 NOT NULL,
	`country` text,
	`caffeine_mg` real,
	`sugar_g` real,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`drink_id`) REFERENCES `drinks`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "variants_gtin14" CHECK(length("gtin") = 14)
);
--> statement-breakpoint
INSERT INTO `__new_variants`("gtin", "drink_id", "size_ml", "pack_count", "country", "caffeine_mg", "sugar_g", "updated_at") SELECT "gtin", "drink_id", "size_ml", "pack_count", "country", "caffeine_mg", "sugar_g", "updated_at" FROM `variants`;--> statement-breakpoint
DROP TABLE `variants`;--> statement-breakpoint
ALTER TABLE `__new_variants` RENAME TO `variants`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `variants_drink_idx` ON `variants` (`drink_id`);--> statement-breakpoint
CREATE TRIGGER variants_change_insert AFTER INSERT ON variants BEGIN
  DELETE FROM catalog_changes WHERE entity = 'variant' AND entity_id = NEW.gtin;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('variant', NEW.gtin, 0);
END;
--> statement-breakpoint
CREATE TRIGGER variants_change_update AFTER UPDATE ON variants BEGIN
  DELETE FROM catalog_changes WHERE entity = 'variant' AND entity_id IN (OLD.gtin, NEW.gtin);
  INSERT INTO catalog_changes (entity, entity_id, deleted) SELECT 'variant', OLD.gtin, 1 WHERE OLD.gtin <> NEW.gtin;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('variant', NEW.gtin, 0);
END;
--> statement-breakpoint
CREATE TRIGGER variants_change_delete AFTER DELETE ON variants BEGIN
  DELETE FROM catalog_changes WHERE entity = 'variant' AND entity_id = OLD.gtin;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('variant', OLD.gtin, 1);
END;
