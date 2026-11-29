/**
 * Shared data types (BRIEF → Data model). These describe JSON as it crosses the API:
 * ids are UUID strings, dates are ISO 8601 strings. The API maps D1 rows to these (D-19).
 */
import type { BarcodeFormat, Gtin14 } from './gtin';

export type Id = string;
export type IsoDateTime = string;

/** ISO 3166-1 alpha-2 country, or a named region set such as "US" or "GB" (D-05). */
export type RegionCode = string;

/** `discontinued` is a fact from the data (D-33); it is the "Discontinued" tag. */
/** `pending`: added by a user (#14, D-37) and waiting for review; only its collectors see it. */
export type DrinkStatus = 'active' | 'discontinued' | 'pending';
export type DataSource = 'openfoodfacts' | 'manual' | 'user';
/** Where a photo came from. Illustrated cans are not images: a drink with `image: null` is drawn (D-10). */
export type ImageSource = 'openfoodfacts' | 'owner' | 'user';

// ---------------------------------------------------------------- Catalog

export interface Brand {
  id: Id;
  name: string;
  slug: string;
  country: RegionCode | null;
  updatedAt: IsoDateTime;
}

/** Image provenance is required on every image (D-07). */
export interface DrinkImage {
  url: string;
  source: ImageSource;
  /** Display name of the photographer. */
  author: string;
  /** SPDX-style id, e.g. "CC-BY-SA-3.0". */
  license: string;
  sourceUrl: string | null;
  /** 0-1 from the image pipeline's quality check (D-10). */
  quality: number;
}

export interface DrinkColors {
  primary: string;
  secondary: string;
  accent: string;
}

/**
 * A credit shown on a drink (D-08). Copied onto the drink when it is earned, so it
 * survives account deletion: a deleted account becomes `{ userId: null, displayName: "Deleted user" }` (D-06).
 */
export interface Credit {
  userId: Id | null;
  displayName: string;
}

/** One collectible: a brand + flavor (D-02). Sugar-free is its own drink. */
export interface Drink {
  id: Id;
  /** Assigned in order, never reused. Shown as No.0412. */
  catalogNumber: number;
  brandId: Id;
  line: string | null;
  flavor: string;
  sugarFree: boolean;
  /**
   * Only true when the product data says "limited edition" or "limited release" outright (D-33).
   * There are no guessed rarity tiers.
   */
  limitedEdition: boolean;
  regions: RegionCode[];
  status: DrinkStatus;
  colors: DrinkColors;
  /** Null until a photo passes the quality check; the app then draws the illustrated can (D-10). */
  image: DrinkImage | null;
  /** First user to log this drink with an approved photo (D-08). */
  firstLoggedBy: Credit | null;
  /** The user whose photo is currently shown, if it's a user photo. */
  photoCredit: Credit | null;
  source: DataSource;
  updatedAt: IsoDateTime;
}

/** One barcode of a drink: a size, pack or country version (D-02). */
export interface Variant {
  gtin: Gtin14;
  drinkId: Id;
  /** Null when the size isn't known. Never guessed (D-30). */
  sizeMl: number | null;
  /** 1 for a single can; multipacks map to the single-can drink. */
  packCount: number;
  country: RegionCode | null;
  caffeineMg: number | null;
  sugarG: number | null;
  updatedAt: IsoDateTime;
}

/**
 * GET /catalog/sync?since=<cursor> (D-11). The app stores the catalog locally and
 * applies these changes. Responses are paged: keep requesting with `cursor` until
 * `hasMore` is false. A first sync (no cursor) pages through the whole catalog.
 */
export interface CatalogSyncResponse {
  brands: Brand[];
  drinks: Drink[];
  variants: Variant[];
  removed: {
    brandIds: Id[];
    drinkIds: Id[];
    gtins: Gtin14[];
  };
  /** Pass back as `since` on the next request. */
  cursor: string;
  /** True when more changes are waiting; request again right away with `cursor`. */
  hasMore: boolean;
  /**
   * Identifies the catalog database (D-22 addendum). A different value from the one stored
   * with the local catalog means a different database: drop it and sync from the start.
   * Optional so the bundled seed source can omit it.
   */
  catalogId?: string;
}

// ---------------------------------------------------------------- Users and auth (D-06)

/** Public view of a user. */
export interface PublicUser {
  id: Id;
  displayName: string;
  avatarUrl: string | null;
}

export interface Me extends PublicUser {
  region: RegionCode;
  createdAt: IsoDateTime;
  hasGoogle: boolean;
  hasApple: boolean;
}

export type AuthProvider = 'google' | 'apple';

/** POST /auth/sign-in. The server verifies the provider's ID token. */
export interface SignInRequest {
  provider: AuthProvider;
  idToken: string;
  /** Sign in with Apple only sends the name on the first sign-in, so the app forwards it. */
  displayName?: string;
}

/** Returned by sign-in and refresh. */
export interface TokenPair {
  accessToken: string;
  /** Seconds until the access token expires (~900). */
  expiresIn: number;
  /** Single use: every refresh returns a new one (rotation with reuse detection). */
  refreshToken: string;
}

export interface SignInResponse extends TokenPair {
  user: Me;
  /** True when this sign-in created the account. */
  isNewUser: boolean;
}

/** POST /auth/refresh. */
export interface RefreshRequest {
  refreshToken: string;
}

/** POST /auth/sign-out. Revokes this refresh token's family. */
export interface SignOutRequest {
  refreshToken: string;
}

// ---------------------------------------------------------------- Collection (D-04)

/** A drink in a user's collection: one per user and drink. */
export interface CollectionEntry {
  drinkId: Id;
  firstLoggedAt: IsoDateTime;
  firstVariantGtin: Gtin14;
  /**
   * The mean of this user's rated logs of the drink, to one decimal (D-35), or null when none is
   * rated. Never shown with a count (D-12).
   */
  averageRating: number | null;
  /**
   * Your most recent log of the drink, rated or not, so any phone can offer "Rate your last log".
   * One log, never a count (D-12). Null only in saves from before D-35.
   */
  lastLog: LastLog | null;
  updatedAt: IsoDateTime;
}

export interface LastLog {
  clientLogId: string;
  seenAt: IsoDateTime;
  rating: number | null;
  note: string | null;
  ratedAt: IsoDateTime | null;
}

/** One scan or log of a drink. Many per drink. Location is coarse and optional. */
export interface Sighting {
  id: Id;
  drinkId: Id;
  gtin: Gtin14;
  seenAt: IsoDateTime;
  /** Geohash, at most 5 characters (~5 km). Never precise coordinates. */
  geohash5: string | null;
  /** This log's rating, 1-5, or null (D-35). */
  rating: number | null;
  note: string | null;
}

/**
 * POST /collection: log a drink. Logs made offline are queued and sent later (D-11).
 * The server normalizes `barcode` itself; send the scanner's `format` so 8-digit codes resolve.
 */
export interface LogRequest {
  /**
   * Generated by the app once per log (a UUID). Resending the same id after a
   * dropped connection returns the original result instead of logging twice.
   */
  clientLogId: string;
  barcode: string;
  format?: BarcodeFormat;
  /** When the user scanned it, which may be well before the request when offline. */
  seenAt: IsoDateTime;
  geohash5?: string;
}

/** Result of POST /collection. */
export interface LogResult {
  entry: CollectionEntry;
  sighting: Sighting;
  /** True when this log added the drink to the collection (triggers the stamp moment). */
  addedToCollection: boolean;
  /** Badges earned by this log, if any. */
  newBadges: UserBadge[];
}

/** PUT /collection/logs/:clientLogId/rating (D-35). The newest `ratedAt` wins. */
export interface RateLogRequest {
  rating: number;
  /** Up to 500 characters; empty or null clears it. */
  note?: string | null;
  /** When the user pressed Save on the phone, which may be well before the request when offline. */
  ratedAt: IsoDateTime;
}

/** One rated log, as `GET /collection/:drinkId/ratings` lists it. Unrated logs never appear (D-12). */
export interface RatedLog {
  clientLogId: string;
  drinkId: Id;
  seenAt: IsoDateTime;
  rating: number;
  note: string | null;
  ratedAt: IsoDateTime;
}

/** Result of rating or clearing a log: the drink's new average. */
export interface RateLogResult {
  /** Null after a clear, or when the newer rating already on the server was kept. */
  log: RatedLog | null;
  averageRating: number | null;
}

// ---------------------------------------------------------------- Feed (D-20, D-39)

/**
 * One post in the feed: a log its owner chose to share (D-39). Never a location, and never a
 * count of anything (D-12).
 */
export interface FeedEntry {
  /** The post's id. */
  id: Id;
  user: PublicUser;
  drinkId: Id;
  postedAt: IsoDateTime;
  /** The log's own rating (D-35): one rating per log, wherever it shows. */
  rating: number | null;
  /** The post's public note: normalized, length-limited and checked (D-39). */
  note: string | null;
  /** Optional photo of the drink. Metadata, including location, is stripped on the phone and the server. */
  photo: FeedPhoto | null;
  /** True on your own posts, which you can delete. */
  isMine: boolean;
}

/** A user's photo on a feed entry, served from R2 (D-20). */
export interface FeedPhoto {
  url: string;
  width: number;
  height: number;
}

/** POST /posts/:postId/report */
export interface ReportRequest {
  reason: 'spam' | 'offensive' | 'other';
  /** What is being reported. Defaults to the whole entry. */
  target?: 'entry' | 'note' | 'photo';
  comment?: string;
}

// ---------------------------------------------------------------- Badges

/** Badge metadata. The rules that award badges live in code. */
export interface Badge {
  id: Id;
  /** Stable key the rule code refers to, e.g. "brand-complete:halden". */
  key: string;
  name: string;
  description: string;
}

export interface UserBadge {
  badgeId: Id;
  earnedAt: IsoDateTime;
}

// ---------------------------------------------------------------- Submissions

export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

/**
 * A photo a user uploaded, with the provenance D-07 requires. Captured at submission
 * time, so approval never depends on the submitter's account still existing.
 */
export interface SubmittedPhoto {
  url: string;
  source: 'user';
  /** The submitter's display name at submission time. */
  author: string;
  /** The submitting user grants this license under the terms of service. */
  license: string;
  sourceUrl: string | null;
  /** The user confirmed they took the photo themselves (no brand or retailer images). */
  ownPhoto: true;
}

export interface NewDrinkPayload {
  gtin: Gtin14;
  brandName: string;
  flavor: string;
  sizeMl: number | null;
  sugarFree: boolean | null;
  /** Per can, as the submitter read it off the can; null when not given (D-30). */
  caffeineMg?: number | null;
  sugarG?: number | null;
  photo: SubmittedPhoto | null;
  /** What later users reported for the same barcode (#14). Values and dates only, no user ids. */
  alsoReported?: {
    brandName: string;
    flavor: string;
    sizeMl: number | null;
    sugarFree: boolean | null;
    caffeineMg?: number | null;
    sugarG?: number | null;
    reportedAt: IsoDateTime;
  }[];
}

export interface PhotoPayload {
  drinkId: Id;
  photo: SubmittedPhoto;
}

export interface CorrectionPayload {
  drinkId: Id;
  /** The barcode it's about, when the correction is for one variant (a size). */
  gtin?: Gtin14;
  /** Field name → suggested value, e.g. { caffeineMg: "160" }. */
  fields: Record<string, string>;
  comment: string | null;
}

interface SubmissionBase {
  id: Id;
  status: SubmissionStatus;
  userId: Id;
  createdAt: IsoDateTime;
  reviewerId: Id | null;
  reviewedAt: IsoDateTime | null;
  /** Shown to the submitter when rejected. */
  reviewNote: string | null;
}

export type Submission =
  | (SubmissionBase & { type: 'newDrink'; payload: NewDrinkPayload })
  | (SubmissionBase & { type: 'photo'; payload: PhotoPayload })
  | (SubmissionBase & { type: 'correction'; payload: CorrectionPayload });

export type SubmissionType = Submission['type'];

// ---------------------------------------------------------------- API envelopes

/** Paged list response used by every list endpoint. */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Error body for every non-2xx API response. */
export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: Record<string, string>;
  };
}
