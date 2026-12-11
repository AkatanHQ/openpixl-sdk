import { OpenPixlClient } from "./client.js";
import type { OpenPixlConfig } from "./types.js";

export class OpenPixl extends OpenPixlClient {
  constructor(config: OpenPixlConfig) {
    super(config);
  }
}

export { OpenPixlError } from "./session.js";
export type {
  OpenPixlConfig,
  CreateEntityOptions,
  CreateSessionEntityOptions,
  UpdateEntityOptions,
  CreateSessionOptions,
  EntityReference,
  Entity,
  EntityType,
  ImageConfig,
  GenerateResult,
  ImageResult,
  UsageResult,
  SessionState,
} from "./types.js";
