import { Session, OpenPixlError } from "./session.js";
import { PRODUCTION_API_BASE_URL } from "./constants.js";
import type {
  OpenPixlConfig,
  CreateSessionOptions,
} from "./types.js";

export class OpenPixlClient {
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;

  public readonly session: SessionManager;

  protected constructor(config: OpenPixlConfig) {
    this.baseUrl = PRODUCTION_API_BASE_URL;
    this.headers = {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${config.apiKey}`,
    };
    this.session = new SessionManager(this.baseUrl, this.headers);
  }
}

class SessionManager {
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;

  constructor(baseUrl: string, headers: Record<string, string>) {
    this.baseUrl = baseUrl;
    this.headers = headers;
  }

  /**
   * Create a new session with entities, model, and config.
   * Returns a Session object with a `.generate(prompt)` method.
   */
  async create(options: CreateSessionOptions): Promise<Session> {
    const body = {
      model: options.model,
      entities: options.entities,
      image_config: options.config,
    };

    const res = await fetch(`${this.baseUrl}/v1/sessions`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to create session: ${error}`);
    }

    const data = await res.json() as { session_id: string };
    return new Session(data.session_id, this.baseUrl, this.headers);
  }

  /**
   * Resume an existing session by ID.
   */
  resume(sessionId: string): Session {
    return new Session(sessionId, this.baseUrl, this.headers);
  }
}
