export interface OpenPixlConfig {
  apiKey: string;
  /** Override the API URL. By default the key decides: `opx_live_` keys use OpenPixl production. */
  baseUrl?: string;
  /**
   * How long to wait for a response, in milliseconds. Defaults to 150000, longer than the API's own
   * 120-second generation timeout. A generation that times out on the client may still finish and be charged.
   */
  timeoutMs?: number;
  /**
   * How often to retry a request that is safe to repeat (reads and deletes) after a timeout, a network error,
   * 429, 502, 503 or 504. Defaults to 2. Billable requests (generations, entity images) are never retried.
   */
  maxRetries?: number;
}

export type EntityType = "character" | "background" | "style";

/** A reusable, organization-owned entity. Use `uid` to attach it to sessions. */
export interface Entity {
  uid: string;
  key: string;
  name: string;
  type: EntityType;
  prompt: string;
  image: ImageResult | null;
  /** UID of the style entity the image was drawn in; `null` for styles. */
  style_uid?: string | null;
  created_at: string;
  updated_at: string;
  usage?: UsageResult;
  job_id?: string;
}

export interface ImageConfig {
  /** Shape of the image, e.g. `"16:9"`: one of the model's `aspect_ratios`. Defaults to `"1:1"`. */
  aspect_ratio?: string;
  format?: "png" | "jpeg" | "webp";
  transparent_background?: boolean;
  quality?: "low" | "medium" | "high" | "xhigh" | "max" | "auto";
  output_resolution?: string;
}

export interface CreateSessionOptions {
  model: string;
  /** Create organization-owned entities as part of session creation. */
  entities?: CreateSessionEntityOptions[];
  /** Preferred: organization-scoped keys returned by `openpixl.entities.create()`. */
  entityKeys?: string[];
  /** UID fallback for callers that identify saved entities by UID. */
  entityUids?: string[];
  config?: ImageConfig;
}

/** What `session.update()` replaces; anything left out stays as it is. */
export interface UpdateSessionOptions {
  model?: string;
  /** The session's entities: new keys are created (and their images generated, which is billable). */
  entities?: CreateSessionEntityOptions[];
  config?: ImageConfig;
}

/** A session after `session.update()`. */
export interface SessionUpdate {
  session_id: string;
  model: string;
  entity_keys: string[];
  entity_uids: string[];
  image_config: ImageConfig | null;
  /** What generating missing entities (and the style they follow) cost. */
  usage: UsageResult;
}

/** An image model, as `models.list()` returns it. */
export interface Model {
  id: string;
  name: string;
  provider: string;
  description?: string;
  capabilities: string[];
  max_reference_images: number;
  /** The aspect ratios the model accepts, e.g. `"16:9"`. */
  aspect_ratios: string[];
  /** Estimated credits (USD) for one image. */
  credits_per_image?: string | number;
  [field: string]: unknown;
}

export interface ModelCatalog {
  models: Model[];
  markup_percent: number;
  storage_usd_per_gb_day: number;
  balance_currency: string;
}

export type EntityReference = { key: string } | { uid: string };

export interface CreateEntityOptions {
  key?: string;
  name: string;
  type?: EntityType;
  /** What to draw. Required unless you give your own picture in `image`. */
  prompt?: string;
  model: string;
  /** Key of a saved style entity to draw in. Without it a new style is generated first (billable). */
  styleKey?: string;
  /** Your own picture (public URL or image data URL) for any entity type. It is stored as is, at no cost. */
  image?: string;
  config?: ImageConfig;
}

/** Entities created with a session share its style, so they take no `styleKey`. */
export type CreateSessionEntityOptions = Omit<CreateEntityOptions, "key" | "styleKey"> & { key: string };

export interface UpdateEntityOptions {
  key?: string;
  name?: string;
  type?: EntityType;
  prompt?: string;
  /** Regenerate the stored reference image; this is a billable image generation. */
  regenerateImage?: boolean;
  /** Required when regenerateImage is true. */
  model?: string;
  /** Redraw in this style; by default the entity keeps the one it was drawn in. */
  styleKey?: string;
  config?: ImageConfig;
}

export interface GenerateOptions {
  /** Descriptions of how entities look or act in this scene, e.g. `"luna is wearing a red scarf"`. */
  entityState?: string[];
  /**
   * Keep the image until you delete it (`true`, billed per day while stored) or only for 24 hours (`false`).
   * Without it the organization's default applies. A stored image can't be fetched after 24 hours otherwise.
   */
  store?: boolean;
  /** This image's shape, e.g. `"16:9"` (one of the session model's `aspect_ratios`). Default: the session's config. */
  aspectRatio?: string;
}

export interface ImageVariants {
  thumb: string;
  medium: string;
}

export interface ImageResult {
  /** The image's id, for `openpixl.images`; absent when the server could not copy the image to storage. */
  id?: string;
  url: string;
  width: number;
  height: number;
  /** Resized copies (320 and 640 px wide), when the server has image resizing set up. */
  variants?: ImageVariants;
  /** Whether the image is kept until deleted; `false` means it can be fetched for 24 hours. */
  stored?: boolean;
  /** When a temporary image stops being available; `null` for stored images. */
  expires_at?: string | null;
  /** What keeping this image costs per day, in USD (credits), for stored images. */
  storage_usd_per_day?: number | null;
}

/** An image in the organization's storage: a generated scene or an entity's (character, background, style) image. */
export interface StoredImage {
  id: string;
  kind: "scene" | "entity";
  entity_uid: string | null;
  entity: { uid: string; key: string; name: string; type: EntityType } | null;
  model: string | null;
  /** The scene's prompt; `null` for entity images. */
  prompt: string | null;
  stored: boolean;
  width: number;
  height: number;
  size_bytes: number;
  storage_usd_per_day: number | null;
  session_id: string | null;
  /** Every session the image belongs to: the sessions that use an entity, or the scene's own session. */
  session_ids: string[];
  job_id: string | null;
  created_at: string;
  /** When a temporary image stops being available; `null` for stored images. */
  expires_at: string | null;
  /** A short-lived signed link; `null` once a temporary image has expired. */
  url: string | null;
  variants?: ImageVariants;
}

export interface StorageSummary {
  /** The organization's default for `store` when a generation does not say. */
  store_images: boolean;
  stored_images: number;
  stored_bytes: number;
  usd_per_gb_day: number;
  estimated_usd_per_day: number;
  /** Set while the balance is used up: stored images are deleted at this time unless funds are added. */
  stored_images_deleted_at: string | null;
}

export interface ListImagesOptions {
  /** 1 to 100; defaults to 20. */
  limit?: number;
  /** `next_before` of the previous page. */
  before?: string;
  kind?: "scene" | "entity";
  stored?: boolean;
  /** Only this session's scenes and the images of the entities it uses. */
  sessionId?: string;
}

export interface ImageList {
  images: StoredImage[];
  /** Pass as `before` to get the next page; `null` on the last page. */
  next_before: string | null;
  storage: StorageSummary;
}

export interface ListSessionsOptions {
  /** 1 to 100; defaults to 30. */
  limit?: number;
}

export interface SessionSummary {
  session_id: string;
  organization_uid: string;
  model: string;
  entity_keys?: string[];
  entity_uids: string[];
  image_config: ImageConfig | null;
  created_at: string;
  last_generated_at: string | null;
  generations: Array<{
    prompt: string;
    image?: ImageResult;
    credits: string;
    created_at: string;
  }>;
}

export interface UsageResult {
  cost_usd: number;
  user_cost_usd?: number;
  /** Credits (USD) charged to the organization owner for this generation, as an exact decimal string. */
  credits: string;
  latency_ms: number;
}

export interface GenerateResult {
  session_id: string;
  image: ImageResult;
  usage: UsageResult;
  job_id: string;
}

export interface SessionState {
  session_id: string;
  organization_uid: string;
  model: string;
  entity_keys?: string[];
  entity_uids: string[];
  image_config: ImageConfig | null;
  created_at: string;
  /** Everything charged in the session, including its style and entity images. */
  usage?: Pick<UsageResult, "cost_usd" | "user_cost_usd" | "credits">;
  generations: Array<{
    prompt: string;
    entity_state: string[] | null;
    image?: ImageResult;
    usage: UsageResult;
    job_id: string | null;
    created_at: string;
  }>;
}
