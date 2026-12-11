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
  created_at: string;
  updated_at: string;
  usage?: UsageResult;
  job_id?: string;
}

/** @deprecated Prefer an entity created with `openpixl.entities.create()`. */
export interface SessionEntity {
  type?: "character" | "background" | "style";
  id?: string;
  image_url?: { url: string };
  text?: string;
}

export interface ImageConfig {
  size?: "1024x1024" | "1792x1024" | "1024x1792";
  format?: "png" | "jpeg" | "webp";
  transparent_background?: boolean;
  quality?: "low" | "medium" | "high" | "xhigh" | "max" | "auto";
  output_resolution?: string;
}

export interface CreateSessionOptions {
  model: string;
  /** Legacy session-only context entities. */
  entities?: SessionEntity[];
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
  prompt: string;
  model: string;
  config?: ImageConfig;
}

export interface UpdateEntityOptions {
  key?: string;
  name?: string;
  type?: EntityType;
  prompt?: string;
  /** Regenerate the stored reference image; this is a billable image generation. */
  regenerateImage?: boolean;
  /** Required when regenerateImage is true. */
  model?: string;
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
  entities: SessionEntity[];
  entity_keys?: string[];
  entity_uids: string[];
  image_config: ImageConfig | null;
  created_at: string;
  generations: Array<{
    prompt: string;
    entity_state: string[] | null;
    image?: ImageResult;
    usage: UsageResult;
    job_id: string | null;
    created_at: string;
  }>;
}
