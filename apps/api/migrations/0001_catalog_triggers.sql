-- Catalog change log for GET /catalog/sync (D-11, D-22).
-- Every insert, update or delete of a brand, drink or variant moves that entity to the end of
-- catalog_changes with a new, larger seq (AUTOINCREMENT never reuses one). Deletes leave a
-- tombstone row (deleted = 1). A change to a drink's regions counts as a change to the drink,
-- unless the drink itself is being deleted (cascade), which must stay a tombstone.
-- Uses DELETE + INSERT rather than INSERT OR REPLACE: an outer "INSERT OR IGNORE" would
-- otherwise override the conflict handling inside the trigger.

CREATE TRIGGER brands_change_insert AFTER INSERT ON brands BEGIN
  DELETE FROM catalog_changes WHERE entity = 'brand' AND entity_id = NEW.id;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('brand', NEW.id, 0);
END;
--> statement-breakpoint
CREATE TRIGGER brands_change_update AFTER UPDATE ON brands BEGIN
  DELETE FROM catalog_changes WHERE entity = 'brand' AND entity_id IN (OLD.id, NEW.id);
  INSERT INTO catalog_changes (entity, entity_id, deleted) SELECT 'brand', OLD.id, 1 WHERE OLD.id <> NEW.id;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('brand', NEW.id, 0);
END;
--> statement-breakpoint
CREATE TRIGGER brands_change_delete AFTER DELETE ON brands BEGIN
  DELETE FROM catalog_changes WHERE entity = 'brand' AND entity_id = OLD.id;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('brand', OLD.id, 1);
END;
--> statement-breakpoint
CREATE TRIGGER drinks_change_insert AFTER INSERT ON drinks BEGIN
  DELETE FROM catalog_changes WHERE entity = 'drink' AND entity_id = NEW.id;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('drink', NEW.id, 0);
END;
--> statement-breakpoint
CREATE TRIGGER drinks_change_update AFTER UPDATE ON drinks BEGIN
  DELETE FROM catalog_changes WHERE entity = 'drink' AND entity_id IN (OLD.id, NEW.id);
  INSERT INTO catalog_changes (entity, entity_id, deleted) SELECT 'drink', OLD.id, 1 WHERE OLD.id <> NEW.id;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('drink', NEW.id, 0);
END;
--> statement-breakpoint
CREATE TRIGGER drinks_change_delete AFTER DELETE ON drinks BEGIN
  DELETE FROM catalog_changes WHERE entity = 'drink' AND entity_id = OLD.id;
  INSERT INTO catalog_changes (entity, entity_id, deleted) VALUES ('drink', OLD.id, 1);
END;
--> statement-breakpoint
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
--> statement-breakpoint
CREATE TRIGGER drink_regions_change_insert AFTER INSERT ON drink_regions BEGIN
  DELETE FROM catalog_changes
    WHERE entity = 'drink' AND entity_id = NEW.drink_id AND deleted = 0
      AND EXISTS (SELECT 1 FROM drinks WHERE id = NEW.drink_id);
  INSERT INTO catalog_changes (entity, entity_id, deleted)
    SELECT 'drink', NEW.drink_id, 0
    WHERE EXISTS (SELECT 1 FROM drinks WHERE id = NEW.drink_id)
      AND NOT EXISTS (SELECT 1 FROM catalog_changes WHERE entity = 'drink' AND entity_id = NEW.drink_id);
END;
--> statement-breakpoint
CREATE TRIGGER drink_regions_change_update AFTER UPDATE ON drink_regions BEGIN
  DELETE FROM catalog_changes
    WHERE entity = 'drink' AND entity_id = NEW.drink_id AND deleted = 0
      AND EXISTS (SELECT 1 FROM drinks WHERE id = NEW.drink_id);
  INSERT INTO catalog_changes (entity, entity_id, deleted)
    SELECT 'drink', NEW.drink_id, 0
    WHERE EXISTS (SELECT 1 FROM drinks WHERE id = NEW.drink_id)
      AND NOT EXISTS (SELECT 1 FROM catalog_changes WHERE entity = 'drink' AND entity_id = NEW.drink_id);
END;
--> statement-breakpoint
CREATE TRIGGER drink_regions_change_delete AFTER DELETE ON drink_regions BEGIN
  DELETE FROM catalog_changes
    WHERE entity = 'drink' AND entity_id = OLD.drink_id AND deleted = 0
      AND EXISTS (SELECT 1 FROM drinks WHERE id = OLD.drink_id);
  INSERT INTO catalog_changes (entity, entity_id, deleted)
    SELECT 'drink', OLD.drink_id, 0
    WHERE EXISTS (SELECT 1 FROM drinks WHERE id = OLD.drink_id)
      AND NOT EXISTS (SELECT 1 FROM catalog_changes WHERE entity = 'drink' AND entity_id = OLD.drink_id);
END;
