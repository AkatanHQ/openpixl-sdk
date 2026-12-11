import type {
  Entity,
  GenerateOptions,
  GenerateResult,
  ImageResult,
  EntityReference,
  SessionEntity,
  SessionState,
  UsageResult,
} from "./types.js";

/**
 * Represents an active session. Provides a `.generate(prompt)` method
 * that blocks until the image is ready.
 */
export class Session {
  public readonly sessionId: string;
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;

  constructor(sessionId: string, baseUrl: string, headers: Record<string, string>) {
    this.sessionId = sessionId;
    this.baseUrl = baseUrl;
    this.headers = headers;
  }

  /**
   * Generate an image within this session context.
   * Blocks until the AI provider returns the result.
   *
   * @param prompt - The scene description. Use `entity<key>` for saved entities.
   * @param entityState - Optional array of entity state descriptions.
   * @returns The generated image with usage information.
   */
  async generate(prompt: string, entityState?: string[]): Promise<GenerateResult> {
    const body: GenerateOptions = { prompt };
    if (entityState) body.entity_state = entityState;

    const res = await fetch(`${this.baseUrl}/v1/sessions/${this.sessionId}/generate`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Generation failed: ${error}`);
    }

    return res.json() as Promise<GenerateResult>;
  }

  /**
   * Attach a saved entity by key (or UID fallback) or add legacy session-only context.
   * Earlier generations are kept; later ones can use the new entity.
   */
  async addEntity(
    entity: string | Entity | EntityReference | SessionEntity,
  ): Promise<{
    session_id: string;
    entity_keys?: string[];
    entity_uids?: string[];
    entities?: SessionEntity[];
  }> {
    const res = await fetch(`${this.baseUrl}/v1/sessions/${this.sessionId}/entities`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(typeof entity === "string"
        ? { entity_uid: entity }
        : "key" in entity
          ? { entity_key: entity.key }
          : "uid" in entity
          ? { entity_uid: entity.uid }
          : entity),
    });

    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to add entity: ${error}`);
    }

    return res.json() as Promise<{
      session_id: string;
      entity_keys?: string[];
      entity_uids?: string[];
      entities?: SessionEntity[];
    }>;
  }

  /**
   * Get the current session state including generation history.
   */
  async getState(): Promise<SessionState> {
    const res = await fetch(`${this.baseUrl}/v1/sessions/${this.sessionId}`, {
      method: "GET",
      headers: this.headers,
    });

    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to get session: ${error}`);
    }

    return res.json() as Promise<SessionState>;
  }

  /**
   * Delete this session and its history.
   */
  async destroy(): Promise<void> {
    const res = await fetch(`${this.baseUrl}/v1/sessions/${this.sessionId}`, {
      method: "DELETE",
      headers: this.headers,
    });

    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to delete session: ${error}`);
    }
  }
}

export class OpenPixlError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "OpenPixlError";
    this.statusCode = statusCode;
  }
}
