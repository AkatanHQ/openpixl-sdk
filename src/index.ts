import { OpenPixlClient } from "./client.js";
import type { OpenPixlConfig } from "./types.js";

export class OpenPixl extends OpenPixlClient {
  constructor(config: OpenPixlConfig) {
    super(config);
  }
}

export { OpenPixlError } from "./http.js";
export { API_BASE_URLS, PRODUCTION_API_BASE_URL } from "./constants.js";
export type { OpenPixlErrorOptions } from "./http.js";
export type { Session } from "./session.js";
export type {
  OpenPixlConfig,
  CreateEntityOptions,
  CreateSessionEntityOptions,
  UpdateEntityOptions,
  CreateSessionOptions,
  UpdateSessionOptions,
  SessionUpdate,
  Model,
  ModelCatalog,
  EntityReference,
  Entity,
  EntityType,
  ImageConfig,
  GenerateResult,
  ImageResult,
  UsageResult,
  SessionState,
  GenerateOptions,
  ImageVariants,
  StoredImage,
  StorageSummary,
  ImageList,
  ListImagesOptions,
  ListSessionsOptions,
  SessionSummary,
} from "./types.js";
