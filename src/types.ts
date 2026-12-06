export interface OpenPixlConfig {
  apiKey: string;
}

export interface Entity {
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
  entities?: Entity[];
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
  organization_id: string;
  model: string;
  entities: Entity[];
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
