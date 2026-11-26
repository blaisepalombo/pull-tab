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
    rarity: text('rarity', {
      enum: ['common', 'uncommon', 'regional', 'limited', 'discontinued'],
    }).notNull(),
    status: text('status', { enum: ['active', 'discontinued'] }).notNull().default('active'),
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
  },
  (t) => [check('catalog_meta_single_row', sql`${t.id} = 1`)],
);

// ---------------------------------------------------------------- Users and auth (D-06)

export const users = sqliteTable('users', {
  id: id(),
  displayName: text('display_name').notNull(),
  avatarUrl: text('avatar_url'),
  region: text('region').notNull().default('US'),
  shareLogs: bool('share_logs').notNull().default(false),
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
    rating: integer('rating'),
    notes: text('notes'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.drinkId] }),
    index('collection_user_first_logged_idx').on(t.userId, t.firstLoggedAt, t.drinkId),
    index('collection_user_updated_idx').on(t.userId, t.updatedAt, t.drinkId),
    check('collection_rating_range', sql`${t.rating} IS NULL OR ${t.rating} BETWEEN 1 AND 5`),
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
    createdAt: text('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('sightings_user_client_log_idx').on(t.userId, t.clientLogId),
    index('sightings_user_drink_idx').on(t.userId, t.drinkId, t.seenAt),
    index('sightings_seen_at_idx').on(t.seenAt),
    check('sightings_geohash5_len', sql`${t.geohash5} IS NULL OR length(${t.geohash5}) <= 5`),
  ],
);

// ---------------------------------------------------------------- Submissions, badges, feed, rarity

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
  },
  (t) => [index('submissions_status_idx').on(t.status, t.createdAt), index('submissions_user_idx').on(t.userId)],
);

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

export const reports = sqliteTable(
  'reports',
  {
    id: id(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The reported feed entry is a sighting (D-20). */
    sightingId: text('sighting_id')
      .notNull()
      .references(() => sightings.id, { onDelete: 'cascade' }),
    reason: text('reason', { enum: ['spam', 'offensive', 'other'] }).notNull(),
    comment: text('comment'),
    status: text('status', { enum: ['open', 'actioned', 'dismissed'] })
      .notNull()
      .default('open'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('reports_status_idx').on(t.status, t.createdAt), index('reports_sighting_idx').on(t.sightingId)],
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

/** Audit log of rarity passes (D-09). */
export const rarityReviews = sqliteTable(
  'rarity_reviews',
  {
    id: id(),
    drinkId: text('drink_id')
      .notNull()
      .references(() => drinks.id, { onDelete: 'cascade' }),
    pass: text('pass', { enum: ['data', 'check1', 'check2', 'manual'] }).notNull(),
    fromRarity: text('from_rarity'),
    toRarity: text('to_rarity').notNull(),
    reasoning: text('reasoning').notNull(),
    reviewer: text('reviewer').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('rarity_reviews_drink_idx').on(t.drinkId, t.createdAt)],
);
