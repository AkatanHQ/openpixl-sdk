import { Session, OpenPixlError } from "./session.js";
import { PRODUCTION_API_BASE_URL } from "./constants.js";
import type {
  OpenPixlConfig,
  CreateEntityOptions,
  CreateSessionEntityOptions,
  CreateSessionOptions,
  UpdateEntityOptions,
  Entity,
} from "./types.js";

export class OpenPixlClient {
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;

  public readonly session: SessionManager;
  public readonly entities: EntityManager;

  protected constructor(config: OpenPixlConfig) {
    this.baseUrl = (config.baseUrl ?? PRODUCTION_API_BASE_URL).replace(/\/+$/, "");
    this.headers = {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${config.apiKey}`,
    };
    this.session = new SessionManager(this.baseUrl, this.headers);
    this.entities = new EntityManager(this.baseUrl, this.headers);
  }
}

class EntityManager {
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;

  constructor(baseUrl: string, headers: Record<string, string>) {
    this.baseUrl = baseUrl;
    this.headers = headers;
  }

  /** Generate and persist a reusable entity image. This is a billable image generation. */
  async create(options: CreateEntityOptions): Promise<Entity> {
    const body = {
      key: options.key,
      name: options.name,
      type: options.type,
      prompt: options.prompt,
      model: options.model,
      style_key: options.styleKey,
      image: options.image,
      image_config: options.config,
    };
    const res = await fetch(`${this.baseUrl}/v1/entities`, {
      method: "POST",
      headers: this.headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to create entity: ${error}`);
    }
    return res.json() as Promise<Entity>;
  }

  async list(): Promise<{ entities: Entity[] }> {
    const res = await fetch(`${this.baseUrl}/v1/entities`, {
      method: "GET",
      headers: this.headers,
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to list entities: ${error}`);
    }
    return res.json() as Promise<{ entities: Entity[] }>;
  }

  /** Get an entity by its key in the organization associated with this API key. */
  async get(key: string): Promise<Entity> {
    return this.getByKey(key);
  }

  /** UID fallback for callers that need the entity's stable public identifier. */
  async getByUid(uid: string): Promise<Entity> {
    const res = await fetch(`${this.baseUrl}/v1/entities/${encodeURIComponent(uid)}`, {
      method: "GET",
      headers: this.headers,
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to get entity: ${error}`);
    }
    return res.json() as Promise<Entity>;
  }

  async getByKey(key: string): Promise<Entity> {
    const res = await fetch(`${this.baseUrl}/v1/entities/by-key/${encodeURIComponent(key)}`, {
      method: "GET",
      headers: this.headers,
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to get entity by key: ${error}`);
    }
    return res.json() as Promise<Entity>;
  }

  /** Update by organization-scoped key; image regeneration is explicit and billable. */
  async update(key: string, options: UpdateEntityOptions): Promise<Entity> {
    return this.updateByKey(key, options);
  }

  /** UID fallback for entity updates. */
  async updateByUid(uid: string, options: UpdateEntityOptions): Promise<Entity> {
    const body = {
      key: options.key,
      name: options.name,
      type: options.type,
      prompt: options.prompt,
      regenerate_image: options.regenerateImage,
      model: options.model,
      style_key: options.styleKey,
      image_config: options.config,
    };
    const res = await fetch(`${this.baseUrl}/v1/entities/${encodeURIComponent(uid)}`, {
      method: "PATCH",
      headers: this.headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to update entity: ${error}`);
    }
    return res.json() as Promise<Entity>;
  }

  /** Update an entity addressed by its organization-unique key. */
  async updateByKey(key: string, options: UpdateEntityOptions): Promise<Entity> {
    const body = {
      key: options.key,
      name: options.name,
      type: options.type,
      prompt: options.prompt,
      regenerate_image: options.regenerateImage,
      model: options.model,
      style_key: options.styleKey,
      image_config: options.config,
    };
    const res = await fetch(`${this.baseUrl}/v1/entities/by-key/${encodeURIComponent(key)}`, {
      method: "PATCH",
      headers: this.headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to update entity by key: ${error}`);
    }
    return res.json() as Promise<Entity>;
  }

  /** Delete by organization-scoped key. */
  async delete(key: string): Promise<void> {
    return this.deleteByKey(key);
  }

  /** UID fallback for deletion. */
  async deleteByUid(uid: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/v1/entities/${encodeURIComponent(uid)}`, {
      method: "DELETE",
      headers: this.headers,
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to delete entity: ${error}`);
    }
  }

  async deleteByKey(key: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/v1/entities/by-key/${encodeURIComponent(key)}`, {
      method: "DELETE",
      headers: this.headers,
    });
    if (!res.ok) {
      const error = await res.text();
      throw new OpenPixlError(res.status, `Failed to delete entity by key: ${error}`);
    }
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
      entities: options.entities?.map((entity: CreateSessionEntityOptions) => ({
        key: entity.key,
        name: entity.name,
        type: entity.type,
        prompt: entity.prompt,
        model: entity.model,
        image: entity.image,
        image_config: entity.config,
      })),
      entity_keys: options.entityKeys,
      entity_uids: options.entityUids,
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
