-- #11: one size suggestion per user and barcode. Suggestions are `correction` submissions whose
-- payload names a `gtin` and a `fields.sizeMl`; this partial expression index makes a resend
-- (or a race between two sends) a no-op. Hand-written because Drizzle can't express it.
CREATE UNIQUE INDEX `submissions_size_suggestion_idx`
  ON `submissions` (`user_id`, json_extract(`payload`, '$.gtin'))
  WHERE `type` = 'correction' AND json_extract(`payload`, '$.fields.sizeMl') IS NOT NULL;
