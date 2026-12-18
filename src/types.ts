export interface OpenPixlConfig {
  apiKey: string;
  /** Override the API URL for local or staging use. Defaults to OpenPixl production. */
  baseUrl?: string;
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
  prompt: string;
  entity_state?: string[];
}

export interface ImageResult {
  url: string;
  width: number;
  height: number;
  /** Resized copies (320 and 640 px wide), when the server has image resizing set up. */
  variants?: { thumb: string; medium: string };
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
