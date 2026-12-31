import { encode, type HttpClient } from "./http.js";
import type {
  CreateSessionEntityOptions,
  Entity,
  EntityReference,
  GenerateOptions,
  GenerateResult,
  SessionState,
  SessionUpdate,
  UpdateSessionOptions,
} from "./types.js";

export { OpenPixlError } from "./http.js";

/** An entity as the API takes it in a session's `entities`. */
export function sessionEntityBody(entity: CreateSessionEntityOptions) {
  return {
    key: entity.key,
    name: entity.name,
    type: entity.type,
    prompt: entity.prompt,
    model: entity.model,
    image: entity.image,
    image_config: entity.config,
  };
}


/**
 * Represents an active session. Provides a `.generate(prompt)` method
 * that blocks until the image is ready.
 */
export class Session {
  public readonly sessionId: string;
  private readonly http: HttpClient;

  constructor(sessionId: string, http: HttpClient) {
    this.sessionId = sessionId;
    this.http = http;
  }

  private get path(): string {
    return `/v1/sessions/${encode(this.sessionId)}`;
  }

  /**
   * Generate an image within this session context. Blocks until the AI provider returns the result.
   * This is billable and is never retried automatically.
   *
   * @param prompt - The scene description. Use `entity<key>` for saved entities.
   * @param options - `store` and `entityState`; an array is read as `entityState`, as in earlier versions.
   * @returns The generated image with usage information.
   */
  async generate(prompt: string, options?: GenerateOptions | string[]): Promise<GenerateResult> {
    const { entityState, store, aspectRatio } = Array.isArray(options)
      ? { entityState: options, store: undefined, aspectRatio: undefined }
      : options ?? {};
    return this.http.request<GenerateResult>("POST", `${this.path}/generate`, {
      body: {
        prompt,
        ...(entityState && { entity_state: entityState }),
        ...(store !== undefined && { store }),
        ...(aspectRatio && { aspect_ratio: aspectRatio }),
      },
      failure: "Generation failed",
    });
  }

  /**
   * Attach a saved entity by key (or UID fallback).
   * Earlier generations are kept; later ones can use the new entity.
   */
  async addEntity(
    entity: string | Entity | EntityReference,
  ): Promise<{
    session_id: string;
    entity_keys?: string[];
    entity_uids?: string[];
  }> {
    return this.http.request("POST", `${this.path}/entities`, {
      body: typeof entity === "string"
        ? { entity_key: entity }
        : "key" in entity
          ? { entity_key: entity.key }
          : "uid" in entity
            ? { entity_uid: entity.uid }
            : entity,
      failure: "Failed to add entity",
    });
  }

  /**
   * Replace the session's model, entities or image config; its generation history stays. Entities it does not know
   * yet are created, and their images generated: that is billable, and `usage` says what it cost.
   */
  async update(options: UpdateSessionOptions): Promise<SessionUpdate> {
    return this.http.request<SessionUpdate>("PATCH", this.path, {
      body: {
        model: options.model,
        entities: options.entities?.map(sessionEntityBody),
        image_config: options.config,
      },
      failure: "Failed to update session",
    });
  }

  /**
   * Get the current session state including generation history.
   */
  async getState(): Promise<SessionState> {
    return this.http.request<SessionState>("GET", this.path, { failure: "Failed to get session" });
  }

  /**
   * Delete this session and its history.
   */
  async destroy(): Promise<void> {
    await this.http.request("DELETE", this.path, { failure: "Failed to delete session" });
  }
}
