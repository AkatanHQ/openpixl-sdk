import { encode, type HttpClient } from "./http.js";
import type {
  Entity,
  EntityReference,
  GenerateOptions,
  GenerateResult,
  SessionState,
} from "./types.js";

export { OpenPixlError } from "./http.js";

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
    const { entityState, store } = Array.isArray(options) ? { entityState: options, store: undefined } : options ?? {};
    return this.http.request<GenerateResult>("POST", `${this.path}/generate`, {
      body: {
        prompt,
        ...(entityState && { entity_state: entityState }),
        ...(store !== undefined && { store }),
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
