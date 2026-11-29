/**
 * D1 schema (BRIEF → Data model, D-02, D-04, D-19). Ids are UUID text, times are ISO 8601 text.
 * Change it only through a migration (`npm run db:generate`). Catalog change-tracking triggers
 * live in a hand-written migration (0001_catalog_triggers.sql) because Drizzle can't express them.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const id = () => text('id').primaryKey();
const bool = (name: string) => integer(name, { mode: 'boolean' });

// ---------------------------------------------------------------- Catalog

export const brands = sqliteTable('brands', {
  id: id(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  country: text('country'),
  updatedAt: text('updated_at').notNull(),
});

export const drinks = sqliteTable(
  'drinks',
  {
    id: id(),
    catalogNumber: integer('catalog_number').notNull().unique(),
    brandId: text('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'restrict' }),
    line: text('line'),
    flavor: text('flavor').notNull(),
    sugarFree: bool('sugar_free').notNull().default(false),
    /** Only when the product data says "limited edition" or "limited release" (D-33). */
    limitedEdition: bool('limited_edition').notNull().default(false),
    /**
     * `pending`: added by a user's quick-add (#14, D-37), visible only to users who have it in
     * their collection, until review approves it. Catalog sync and every public read skip it.
     */
    status: text('status', { enum: ['active', 'discontinued', 'pending'] }).notNull().default('active'),
    colorPrimary: text('color_primary').notNull(),
    colorSecondary: text('color_secondary').notNull(),
    colorAccent: text('color_accent').notNull(),
    imageUrl: text('image_url'),
    imageSource: text('image_source', { enum: ['openfoodfacts', 'owner', 'user'] }),
    imageAuthor: text('image_author'),
    imageLicense: text('image_license'),
    imageSourceUrl: text('image_source_url'),
    imageQuality: real('image_quality'),
    firstLoggedByUserId: text('first_logged_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    firstLoggedByName: text('first_logged_by_name'),
    photoCreditUserId: text('photo_credit_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    photoCreditName: text('photo_credit_name'),
    source: text('source', { enum: ['openfoodfacts', 'manual', 'user'] }).notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('drinks_brand_idx').on(t.brandId),
    // Image provenance is all-or-nothing (D-07).
    check(
      'drinks_image_complete',
      sql`(${t.imageUrl} IS NULL AND ${t.imageSource} IS NULL AND ${t.imageAuthor} IS NULL AND ${t.imageLicense} IS NULL AND ${t.imageQuality} IS NULL)
        OR (${t.imageUrl} IS NOT NULL AND ${t.imageSource} IS NOT NULL AND ${t.imageAuthor} IS NOT NULL AND ${t.imageLicense} IS NOT NULL AND ${t.imageQuality} IS NOT NULL)`,
    ),
    // A credit id never exists without a display name; the name outlives the account (D-08).
    check('drinks_first_logged_named', sql`${t.firstLoggedByUserId} IS NULL OR ${t.firstLoggedByName} IS NOT NULL`),
    check('drinks_photo_credit_named', sql`${t.photoCreditUserId} IS NULL OR ${t.photoCreditName} IS NOT NULL`),
  ],
);

export const drinkRegions = sqliteTable(
  'drink_regions',
  {
    drinkId: text('drink_id')
      .notNull()
      .references(() => drinks.id, { onDelete: 'cascade' }),
    region: text('region').notNull(),
  },
  (t) => [primaryKey({ columns: [t.drinkId, t.region] }), index('drink_regions_region_idx').on(t.region)],
);

export const variants = sqliteTable(
  'variants',
  {
    gtin: text('gtin').primaryKey(),
    drinkId: text('drink_id')
      .notNull()
      .references(() => drinks.id, { onDelete: 'cascade' }),
    // Null when the size isn't known: never guessed (D-30).
    sizeMl: integer('size_ml'),
    packCount: integer('pack_count').notNull().default(1),
    country: text('country'),
    caffeineMg: real('caffeine_mg'),
    sugarG: real('sugar_g'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('variants_drink_idx').on(t.drinkId), check('variants_gtin14', sql`length(${t.gtin}) = 14`)],
);

/**
 * Catalog change log for GET /catalog/sync (D-11, D-22). One row per brand, drink or variant at
 * its latest change; `seq` only grows. Maintained by triggers, never written by application code.
 */
export const catalogChanges = sqliteTable(
  'catalog_changes',
  {
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    entity: text('entity', { enum: ['brand', 'drink', 'variant'] }).notNull(),
    entityId: text('entity_id').notNull(),
    deleted: bool('deleted').notNull(),
  },
  (t) => [uniqueIndex('catalog_changes_entity_idx').on(t.entity, t.entityId)],
);

/**
 * One row: a random id set once when the database is created (D-22 addendum). The app keeps it
 * with its stored catalog, so a sync against a different database starts over instead of
 * applying this database's changes on top of another one's.
 */
export const catalogMeta = sqliteTable(
  'catalog_meta',
  {
    id: integer('id').primaryKey(),
    catalogId: text('catalog_id').notNull(),
    /**
     * The next catalog number the API hands out, for live Open Food Facts imports and quick-adds
     * (D-38). It starts at 10001 and only grows; the pipeline numbers stay below 10000.
     */
    nextCatalogNumber: integer('next_catalog_number').notNull().default(10001),
  },
  (t) => [check('catalog_meta_single_row', sql`${t.id} = 1`)],
);

// ---------------------------------------------------------------- Users and auth (D-06)

export const users = sqliteTable('users', {
  id: id(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  region: text('region').notNull().default('US'),
  createdAt: text('created_at').notNull(),
});

export const authIdentities = sqliteTable(
  'auth_identities',
  {
    provider: text('provider', { enum: ['google', 'apple'] }).notNull(),
    subject: text('subject').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.subject] }), index('auth_identities_user_idx').on(t.userId)],
);

export const refreshTokens = sqliteTable(
  'refresh_tokens',
  {
    /** SHA-256 hex of the token. The token itself is never stored. */
    tokenHash: text('token_hash').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: text('family_id').notNull(),
    createdAt: text('created_at').notNull(),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at'),
  },
  (t) => [index('refresh_tokens_family_idx').on(t.familyId), index('refresh_tokens_user_idx').on(t.userId)],
);

// ---------------------------------------------------------------- Collection (D-04)

export const collection = sqliteTable(
  'collection',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    drinkId: text('drink_id')
      .notNull()
      .references(() => drinks.id, { onDelete: 'restrict' }),
    firstLoggedAt: text('first_logged_at').notNull(),
    firstVariantGtin: text('first_variant_gtin').notNull(),
    /** Bumped when a log of this drink is rated (D-35), so sync picks up the new average. */
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.drinkId] }),
    index('collection_user_first_logged_idx').on(t.userId, t.firstLoggedAt, t.drinkId),
    index('collection_user_updated_idx').on(t.userId, t.updatedAt, t.drinkId),
  ],
);

export const sightings = sqliteTable(
  'sightings',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    drinkId: text('drink_id')
      .notNull()
      .references(() => drinks.id, { onDelete: 'restrict' }),
    gtin: text('gtin').notNull(),
    seenAt: text('seen_at').notNull(),
    /** Coarse location only: a geohash of at most 5 characters. */
    geohash5: text('geohash5'),
    clientLogId: text('client_log_id').notNull(),
    /** Whether this log added the drink to the collection, so a retried request gets the same answer. */
    createdCollection: bool('created_collection').notNull(),
    /** This log's rating, 1-5 (D-35). Averaged per drink on read; never counted or totalled (D-12). */
    rating: integer('rating'),
    note: text('note'),
    /** When the rating was last set or cleared on the phone. The newest wins. */
    ratedAt: text('rated_at'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('sightings_user_client_log_idx').on(t.userId, t.clientLogId),
    index('sightings_user_drink_idx').on(t.userId, t.drinkId, t.seenAt),
    index('sightings_seen_at_idx').on(t.seenAt),
    check('sightings_rating_range', sql`${t.rating} IS NULL OR ${t.rating} BETWEEN 1 AND 5`),
    check('sightings_geohash5_len', sql`${t.geohash5} IS NULL OR length(${t.geohash5}) <= 5`),
  ],
);

// ---------------------------------------------------------------- Submissions, badges, feed

export const submissions = sqliteTable(
  'submissions',
  {
    id: id(),
    type: text('type', { enum: ['newDrink', 'photo', 'correction'] }).notNull(),
    /** JSON matching the shared payload type for `type`. */
    payload: text('payload').notNull(),
    status: text('status', { enum: ['pending', 'approved', 'rejected'] })
      .notNull()
      .default('pending'),
    /** Null once the submitter deletes their account (reviewed submissions are kept). */
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Admin identity from Cloudflare Access (D-21), not a users row. */
    reviewerId: text('reviewer_id'),
    reviewNote: text('review_note'),
    createdAt: text('created_at').notNull(),
    reviewedAt: text('reviewed_at'),
    /** The pending drink a `newDrink` submission created (#14, D-37). One submission per drink. */
    drinkId: text('drink_id').references(() => drinks.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('submissions_status_idx').on(t.status, t.createdAt),
    index('submissions_user_idx').on(t.userId),
    uniqueIndex('submissions_new_drink_idx').on(t.drinkId).where(sql`${t.type} = 'newDrink'`),
  ],
);

/**
 * Barcodes Open Food Facts had nothing usable for (#14): not found, or not an energy drink. Kept
 * so the same miss isn't fetched again on every scan; retried after `OFF_MISS_TTL_DAYS`.
 * Only the barcode is stored, never who scanned it.
 */
export const offMisses = sqliteTable('off_misses', {
  gtin: text('gtin').primaryKey(),
  reason: text('reason', { enum: ['not_found', 'not_energy_drink', 'unusable'] }).notNull(),
  checkedAt: text('checked_at').notNull(),
});

export const badges = sqliteTable('badges', {
  id: id(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
});

export const userBadges = sqliteTable(
  'user_badges',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeId: text('badge_id')
      .notNull()
      .references(() => badges.id, { onDelete: 'cascade' }),
    earnedAt: text('earned_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badgeId] })],
);

// ---------------------------------------------------------------- Posts (D-39)

/**
 * A photo uploaded for a post, stored in R2 without metadata. It's uploaded before the post
 * exists; one no post points at is unattached and swept after an hour.
 */
export const postPhotos = sqliteTable(
  'post_photos',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    r2Key: text('r2_key').notNull().unique(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bytes: integer('bytes').notNull(),
    // Provenance (CLAUDE.md): the user's own photo, under the Terms' license.
    source: text('source', { enum: ['user'] }).notNull(),
    author: text('author').notNull(),
    license: text('license').notNull(),
    sourceUrl: text('source_url'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('post_photos_user_idx').on(t.userId, t.createdAt)],
);

/** A log its owner shared (D-39): one post per log. The rating is the log's own (D-35). */
export const posts = sqliteTable(
  'posts',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sightingId: text('sighting_id')
      .notNull()
      .unique()
      .references(() => sightings.id, { onDelete: 'cascade' }),
    /** Copied from the log, for the pending-drink filter and the once-a-day rule. */
    drinkId: text('drink_id')
      .notNull()
      .references(() => drinks.id, { onDelete: 'restrict' }),
    note: text('note'),
    photoId: text('photo_id')
      .unique()
      .references(() => postPhotos.id, { onDelete: 'set null' }),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    index('posts_created_idx').on(t.createdAt, t.id),
    index('posts_user_drink_idx').on(t.userId, t.drinkId, t.createdAt),
    check('posts_note_len', sql`${t.note} IS NULL OR length(${t.note}) <= 200`),
  ],
);

/** A report of a post, its note or its photo, for the admin queue (D-21, #15). */
export const reports = sqliteTable(
  'reports',
  {
    id: id(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    target: text('target', { enum: ['entry', 'note', 'photo'] }).notNull(),
    reason: text('reason', { enum: ['spam', 'offensive', 'other'] }).notNull(),
    comment: text('comment'),
    status: text('status', { enum: ['open', 'actioned', 'dismissed'] })
      .notNull()
      .default('open'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('reports_once_idx').on(t.reporterId, t.postId, t.target),
    index('reports_status_idx').on(t.status, t.createdAt),
    index('reports_post_idx').on(t.postId),
  ],
);

export const userHides = sqliteTable(
  'user_hides',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    hiddenUserId: text('hidden_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.hiddenUserId] }), index('user_hides_hidden_idx').on(t.hiddenUserId)],
);

