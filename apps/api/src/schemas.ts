/**
 * zod schemas for every request and response. They validate input and generate the OpenAPI
 * docs. Response schemas mirror the `@app/shared` types; handlers build values typed with the
 * shared types, so a mismatch fails the typecheck.
 */
import {
  COLLECTION_SORTS,
  NEW_DRINK_BRAND_MAX,
  NEW_DRINK_CAFFEINE_MAX_MG,
  NEW_DRINK_FLAVOR_MAX,
  NEW_DRINK_SUGAR_MAX_G,
  POST_NOTE_MAX,
  SUPPORTED_REGIONS,
} from '@app/shared';
import { z } from '@hono/zod-openapi';

const isoDateTime = z.string().openapi({ format: 'date-time', example: '2026-11-23T18:04:00.000Z' });
const gtin14 = z.string().regex(/^\d{14}$/).openapi({ example: '02000000000015' });
const uuid = z.uuid();

// ---------------------------------------------------------------- Errors

export const ApiErrorSchema = z
  .object({
    error: z.object({
      code: z.string().openapi({ example: 'validation_failed' }),
      message: z.string(),
      details: z.record(z.string(), z.string()).optional(),
    }),
  })
  .openapi('ApiError');

// ---------------------------------------------------------------- Catalog

export const BrandSchema = z
  .object({
    id: uuid,
    name: z.string(),
    slug: z.string(),
    country: z.string().nullable(),
    updatedAt: isoDateTime,
  })
  .openapi('Brand');

const CreditSchema = z.object({ userId: uuid.nullable(), displayName: z.string() }).openapi('Credit');

export const DrinkSchema = z
  .object({
    id: uuid,
    catalogNumber: z.number().int(),
    brandId: uuid,
    line: z.string().nullable(),
    flavor: z.string(),
    sugarFree: z.boolean(),
    limitedEdition: z.boolean().openapi({ description: 'Only when the product data says "limited edition" or "limited release" (D-33).' }),
    regions: z.array(z.string()),
    status: z.enum(['active', 'discontinued', 'pending']),
    colors: z.object({ primary: z.string(), secondary: z.string(), accent: z.string() }),
    image: z
      .object({
        url: z.string(),
        source: z.enum(['openfoodfacts', 'owner', 'user']),
        author: z.string(),
        license: z.string(),
        sourceUrl: z.string().nullable(),
        quality: z.number(),
      })
      .nullable(),
    firstLoggedBy: CreditSchema.nullable(),
    photoCredit: CreditSchema.nullable(),
    source: z.enum(['openfoodfacts', 'manual', 'user']),
    updatedAt: isoDateTime,
  })
  .openapi('Drink');

export const VariantSchema = z
  .object({
    gtin: gtin14,
    drinkId: uuid,
    sizeMl: z.number().int().nullable(),
    packCount: z.number().int(),
    country: z.string().nullable(),
    caffeineMg: z.number().nullable(),
    sugarG: z.number().nullable(),
    updatedAt: isoDateTime,
  })
  .openapi('Variant');

export const CatalogSyncQuerySchema = z.object({
  since: z.string().max(200).optional().openapi({ description: 'The `cursor` from the previous response.' }),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
});

export const CatalogSyncResponseSchema = z
  .object({
    brands: z.array(BrandSchema),
    drinks: z.array(DrinkSchema),
    variants: z.array(VariantSchema),
    removed: z.object({ brandIds: z.array(uuid), drinkIds: z.array(uuid), gtins: z.array(gtin14) }),
    cursor: z.string(),
    hasMore: z.boolean(),
    catalogId: z.string().openapi({ description: 'Set once per database. If it changes, drop the stored catalog and sync from the start.' }),
  })
  .openapi('CatalogSyncResponse');

export const DrinkIdParamSchema = z.object({ id: uuid.openapi({ param: { name: 'id', in: 'path' } }) });

export const DrinkDetailResponseSchema = z
  .object({ drink: DrinkSchema, brand: BrandSchema, variants: z.array(VariantSchema) })
  .openapi('DrinkDetailResponse');

export const BarcodeParamSchema = z.object({
  code: z
    .string()
    .min(1)
    .max(32)
    .openapi({ param: { name: 'code', in: 'path' }, example: '012345678905' }),
});

const barcodeFormat = z.enum(['ean13', 'ean8', 'upc_a', 'upc_e', 'gtin14', 'itf14']);

export const BarcodeQuerySchema = z.object({ format: barcodeFormat.optional() });

export const BarcodeLookupResponseSchema = z
  .object({
    candidates: z.array(gtin14),
    matches: z.array(z.object({ variant: VariantSchema, drink: DrinkSchema })),
  })
  .openapi('BarcodeLookupResponse');

/** The largest single can or bottle a size suggestion can name (a 32 oz can is 946 ml). */
export const SIZE_SUGGESTION_MAX_ML = 1000;

export const SizeSuggestionRequestSchema = z
  .object({
    barcode: z.string().min(1).max(32),
    format: barcodeFormat.optional(),
    sizeMl: z.number().int().min(1).max(SIZE_SUGGESTION_MAX_ML),
  })
  .strict()
  .openapi('SizeSuggestionRequest');

export const SizeSuggestionResponseSchema = z
  .object({ gtin: gtin14, sizeMl: z.number().int(), status: z.literal('pending') })
  .openapi('SizeSuggestionResponse');

// ---------------------------------------------------------------- Auth and users

const displayName = z.string().trim().min(1).max(40);

export const MeSchema = z
  .object({
    id: uuid,
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    region: z.string(),
    createdAt: isoDateTime,
    hasGoogle: z.boolean(),
    hasApple: z.boolean(),
  })
  .openapi('Me');

export const SignInRequestSchema = z
  .object({
    provider: z.enum(['google', 'apple']),
    idToken: z.string().min(1).max(8192),
    displayName: displayName.optional(),
  })
  .openapi('SignInRequest');

export const TokenPairSchema = z
  .object({ accessToken: z.string(), expiresIn: z.number().int(), refreshToken: z.string() })
  .openapi('TokenPair');

export const SignInResponseSchema = TokenPairSchema.extend({ user: MeSchema, isNewUser: z.boolean() }).openapi(
  'SignInResponse',
);

const refreshToken = z.string().min(20).max(200);
export const RefreshRequestSchema = z.object({ refreshToken }).openapi('RefreshRequest');
export const SignOutRequestSchema = z.object({ refreshToken }).openapi('SignOutRequest');

export const UpdateMeRequestSchema = z
  .object({
    displayName: displayName.optional(),
    region: z.enum(SUPPORTED_REGIONS).optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Send at least one field.' })
  .openapi('UpdateMeRequest');

// ---------------------------------------------------------------- Collection

export const CollectionEntrySchema = z
  .object({
    drinkId: uuid,
    firstLoggedAt: isoDateTime,
    firstVariantGtin: gtin14,
    averageRating: z.number().min(1).max(5).nullable(),
    lastLog: z
      .object({
        clientLogId: z.string(),
        seenAt: isoDateTime,
        rating: z.number().int().min(1).max(5).nullable(),
        note: z.string().nullable(),
        ratedAt: isoDateTime.nullable(),
      })
      .nullable(),
    updatedAt: isoDateTime,
  })
  .openapi('CollectionEntry');

const SightingSchema = z
  .object({
    id: uuid,
    drinkId: uuid,
    gtin: gtin14,
    seenAt: isoDateTime,
    geohash5: z.string().nullable(),
    rating: z.number().int().min(1).max(5).nullable(),
    note: z.string().nullable(),
  })
  .openapi('Sighting');

const UserBadgeSchema = z.object({ badgeId: uuid, earnedAt: isoDateTime }).openapi('UserBadge');

/** A future `seenAt` is allowed only this far ahead, for clock skew. */
export const SEEN_AT_MAX_SKEW_MS = 5 * 60 * 1000;
/** No log can predate the project (stops a bad clock from moving first-logged dates to year 1). */
const SEEN_AT_MIN_MS = Date.parse('2026-01-01T00:00:00Z');

/** A time set on the phone: not in the future (beyond clock skew), not before the project. */
const phoneTime = (name: string) =>
  z.iso
    .datetime({ offset: true })
    .refine((v) => Date.parse(v) <= Date.now() + SEEN_AT_MAX_SKEW_MS, { message: `${name} is in the future.` })
    .refine((v) => Date.parse(v) >= SEEN_AT_MIN_MS, { message: `${name} is too far in the past.` });

export const LogRequestSchema = z
  .object({
    clientLogId: uuid,
    barcode: z.string().min(1).max(32),
    format: barcodeFormat.optional(),
    seenAt: phoneTime('seenAt'),
    geohash5: z
      .string()
      .regex(/^[0-9bcdefghjkmnpqrstuvwxyz]{1,5}$/, { message: 'Must be a geohash of at most 5 characters.' })
      .optional(),
  })
  .openapi('LogRequest');

export const LogResultSchema = z
  .object({
    entry: CollectionEntrySchema,
    sighting: SightingSchema,
    addedToCollection: z.boolean(),
    newBadges: z.array(UserBadgeSchema),
  })
  .openapi('LogResult');

/** Quick-add (#14, D-37). Plain text, trimmed; the reviewer fixes spelling at approval. */
const shortText = (max: number) => z.string().trim().min(1).max(max);

export const NewDrinkRequestSchema = z
  .object({
    clientLogId: uuid,
    barcode: z.string().min(1).max(32),
    format: barcodeFormat.optional(),
    seenAt: phoneTime('seenAt'),
    brandId: uuid.optional(),
    brandName: shortText(NEW_DRINK_BRAND_MAX).optional(),
    flavor: shortText(NEW_DRINK_FLAVOR_MAX),
    sizeMl: z.number().int().min(1).max(SIZE_SUGGESTION_MAX_ML).nullable(),
    sugarFree: z.boolean(),
    caffeineMg: z.number().min(0).max(NEW_DRINK_CAFFEINE_MAX_MG).nullable().optional(),
    sugarG: z.number().min(0).max(NEW_DRINK_SUGAR_MAX_G).nullable().optional(),
  })
  .strict()
  .refine((v) => (v.brandId === undefined) !== (v.brandName === undefined), { message: 'Send brandId or brandName, not both.' })
  .refine((v) => !(v.sugarFree && (v.sugarG ?? 0) > 0), { message: 'A sugar-free drink has no sugar.', path: ['sugarG'] })
  .openapi('NewDrinkRequest');

export const NewDrinkResponseSchema = z
  .object({ drink: DrinkSchema, brand: BrandSchema, variant: VariantSchema, log: LogResultSchema, merged: z.boolean() })
  .openapi('NewDrinkResponse');

export const PendingDrinkSchema = z.object({ drink: DrinkSchema, brand: BrandSchema, variants: z.array(VariantSchema) }).openapi('PendingDrink');

export const PendingDrinkPageSchema = z
  .object({ items: z.array(PendingDrinkSchema), nextCursor: z.string().nullable() })
  .openapi('PendingDrinkPage');

export const PendingDrinksQuerySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const NOTES_MAX_LENGTH = 500;

export const RateLogRequestSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    note: z.string().max(NOTES_MAX_LENGTH).nullable().optional(),
    ratedAt: phoneTime('ratedAt'),
  })
  .strict()
  .openapi('RateLogRequest');

export const ClearRatingQuerySchema = z.object({ ratedAt: phoneTime('ratedAt') });

export const RatedLogSchema = z
  .object({
    clientLogId: uuid,
    drinkId: uuid,
    seenAt: isoDateTime,
    rating: z.number().int().min(1).max(5),
    note: z.string().nullable(),
    ratedAt: isoDateTime,
  })
  .openapi('RatedLog');

export const RateLogResultSchema = z
  .object({ log: RatedLogSchema.nullable(), averageRating: z.number().min(1).max(5).nullable() })
  .openapi('RateLogResult');

export const ClientLogIdPathSchema = z.object({
  clientLogId: uuid.openapi({ param: { name: 'clientLogId', in: 'path' } }),
});

export const RatingsQuerySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const RatedLogPageSchema = z
  .object({ items: z.array(RatedLogSchema), nextCursor: z.string().nullable() })
  .openapi('RatedLogPage');

export const DrinkIdPathSchema = z.object({ drinkId: uuid.openapi({ param: { name: 'drinkId', in: 'path' } }) });

export const CollectionQuerySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  sort: z.enum(COLLECTION_SORTS).default('firstLoggedAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export const CollectionPageSchema = z
  .object({ items: z.array(CollectionEntrySchema), nextCursor: z.string().nullable() })
  .openapi('CollectionPage');

// ---------------------------------------------------------------- Posts and feed (D-39)

const ratedAtPair = (v: { rating?: number | undefined; ratedAt?: string | undefined }) => (v.rating === undefined) === (v.ratedAt === undefined);

export const CreatePostRequestSchema = z
  .object({
    clientLogId: uuid,
    log: z
      .object({ barcode: z.string().min(1).max(32), format: barcodeFormat.optional(), seenAt: phoneTime('seenAt') })
      .strict()
      .optional(),
    rating: z.number().int().min(1).max(5).optional(),
    ratedAt: phoneTime('ratedAt').optional(),
    // Checked after normalizing (length in characters, links, words): this only caps the raw size.
    note: z.string().max(POST_NOTE_MAX * 4).optional(),
    photoId: uuid.optional(),
  })
  .strict()
  .refine(ratedAtPair, { message: 'Send rating and ratedAt together.', path: ['ratedAt'] })
  .openapi('CreatePostRequest');

export const PublicUserSchema = z
  .object({ id: uuid, displayName: z.string(), avatarUrl: z.string().nullable() })
  .openapi('PublicUser');

export const FeedPhotoSchema = z
  .object({ url: z.string(), width: z.number().int(), height: z.number().int() })
  .openapi('FeedPhoto');

export const FeedEntrySchema = z
  .object({
    id: uuid,
    user: PublicUserSchema,
    drinkId: uuid,
    postedAt: isoDateTime,
    rating: z.number().int().min(1).max(5).nullable(),
    note: z.string().nullable(),
    photo: FeedPhotoSchema.nullable(),
    isMine: z.boolean(),
  })
  .openapi('FeedEntry');

export const FeedPageSchema = z.object({ items: z.array(FeedEntrySchema), nextCursor: z.string().nullable() }).openapi('FeedPage');

export const FeedQuerySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const PostPhotoUploadSchema = z
  .object({ photoId: uuid, width: z.number().int(), height: z.number().int() })
  .openapi('PostPhotoUpload');

export const PostIdPathSchema = z.object({ postId: uuid.openapi({ param: { name: 'postId', in: 'path' } }) });
export const PhotoIdPathSchema = z.object({ photoId: uuid.openapi({ param: { name: 'photoId', in: 'path' } }) });
export const UserIdPathSchema = z.object({ userId: uuid.openapi({ param: { name: 'userId', in: 'path' } }) });

export const ReportRequestSchema = z
  .object({
    reason: z.enum(['spam', 'offensive', 'other']),
    target: z.enum(['entry', 'note', 'photo']).optional(),
    comment: z.string().max(500).optional(),
  })
  .strict()
  .openapi('ReportRequest');

export const HiddenUserPageSchema = z
  .object({ items: z.array(z.object({ user: PublicUserSchema, hiddenAt: isoDateTime })), nextCursor: z.string().nullable() })
  .openapi('HiddenUserPage');

export const HidesQuerySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
