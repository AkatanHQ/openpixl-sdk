import { OpenPixlClient } from "./client.js";
import { PRODUCTION_API_BASE_URL } from "./constants.js";
import type { OpenPixlConfig } from "./types.js";

export class OpenPixl extends OpenPixlClient {
  constructor(config: OpenPixlConfig) {
    super(config, PRODUCTION_API_BASE_URL);
  }
}

export { OpenPixlError } from "./session.js";
export type {
  OpenPixlConfig,
  CreateSessionOptions,
  Entity,
  ImageConfig,
  GenerateResult,
  ImageResult,
  UsageResult,
  SessionState,
} from "./types.js";
