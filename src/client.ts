import { Session, sessionEntityBody } from "./session.js";
import { HttpClient, encode } from "./http.js";
import { apiBaseUrlFor } from "./constants.js";
import type {
  OpenPixlConfig,
  CreateEntityOptions,
  CreateSessionOptions,
  UpdateEntityOptions,
  Entity,
  ImageList,
  ListImagesOptions,
  ListSessionsOptions,
  ModelCatalog,
  SessionSummary,
  StoredImage,
} from "./types.js";

export class OpenPixlClient {
  public readonly session: SessionManager;
  public readonly entities: EntityManager;
  public readonly images: ImageManager;
  public readonly models: ModelManager;

  protected constructor(config: OpenPixlConfig) {
    const http = new HttpClient(
      (config.baseUrl ?? apiBaseUrlFor(config.apiKey)).replace(/\/+$/, ""),
      config.apiKey,
      config.timeoutMs,
      config.maxRetries,
    );
    this.session = new SessionManager(http);
    this.entities = new EntityManager(http);
    this.images = new ImageManager(http);
    this.models = new ModelManager(http);
  }
}

class ModelManager {
  constructor(private readonly http: HttpClient) {}

  /** The image models you can use, with their aspect ratios and estimated price per image. */
  async list(): Promise<ModelCatalog> {
    return this.http.request("GET", "/models", { failure: "Failed to list models" });
  }
}

function updateBody(options: UpdateEntityOptions) {
  return {
    key: options.key,
    name: options.name,
    type: options.type,
    prompt: options.prompt,
    regenerate_image: options.regenerateImage,
    model: options.model,
    style_key: options.styleKey,
    image_config: options.config,
  };
}

class EntityManager {
  constructor(private readonly http: HttpClient) {}

  /** Generate and persist a reusable entity image. This is a billable image generation. */
  async create(options: CreateEntityOptions): Promise<Entity> {
    return this.http.request<Entity>("POST", "/v1/entities", {
      body: {
        key: options.key,
        name: options.name,
        type: options.type,
        prompt: options.prompt,
        model: options.model,
        style_key: options.styleKey,
        image: options.image,
        image_config: options.config,
      },
      failure: "Failed to create entity",
    });
  }

  async list(): Promise<{ entities: Entity[] }> {
    return this.http.request("GET", "/v1/entities", { failure: "Failed to list entities" });
  }

  /** Get an entity by its key in the organization associated with this API key. */
  async get(key: string): Promise<Entity> {
    return this.http.request("GET", `/v1/entities/${encode(key)}`, { failure: "Failed to get entity" });
  }

  /** Get an entity by its OpenPixl uid. */
  async getByUid(uid: string): Promise<Entity> {
    return this.http.request("GET", `/v1/entities/by-uid/${encode(uid)}`, { failure: "Failed to get entity" });
  }

  /** Update an entity by its key; image regeneration is explicit and billable. */
  async update(key: string, options: UpdateEntityOptions): Promise<Entity> {
    return this.http.request("PATCH", `/v1/entities/${encode(key)}`, {
      body: updateBody(options),
      failure: "Failed to update entity",
    });
  }

  /** Update an entity by its OpenPixl uid. */
  async updateByUid(uid: string, options: UpdateEntityOptions): Promise<Entity> {
    return this.http.request("PATCH", `/v1/entities/by-uid/${encode(uid)}`, {
      body: updateBody(options),
      failure: "Failed to update entity",
    });
  }

  /** Delete an entity by its key. */
  async delete(key: string): Promise<void> {
    await this.http.request("DELETE", `/v1/entities/${encode(key)}`, { failure: "Failed to delete entity" });
  }

  /** Delete an entity by its OpenPixl uid. */
  async deleteByUid(uid: string): Promise<void> {
    await this.http.request("DELETE", `/v1/entities/by-uid/${encode(uid)}`, { failure: "Failed to delete entity" });
  }
}

class SessionManager {
  constructor(private readonly http: HttpClient) {}

  /**
   * Create a new session with entities, model, and config.
   * Returns a Session object with a `.generate(prompt)` method.
   */
  async create(options: CreateSessionOptions): Promise<Session> {
    const data = await this.http.request<{ session_id: string }>("POST", "/v1/sessions", {
      body: {
        model: options.model,
        entities: options.entities?.map(sessionEntityBody),
        entity_keys: options.entityKeys,
        entity_uids: options.entityUids,
        image_config: options.config,
      },
      failure: "Failed to create session",
    });
    return new Session(data.session_id, this.http);
  }

  /** Sessions that have generations, newest first, each with its images. */
  async list(options: ListSessionsOptions = {}): Promise<{ sessions: SessionSummary[] }> {
    return this.http.request("GET", "/v1/sessions", {
      query: { limit: options.limit },
      failure: "Failed to list sessions",
    });
  }

  /**
   * Resume an existing session by ID.
   */
  resume(sessionId: string): Session {
    return new Session(sessionId, this.http);
  }
}

/**
 * The organization's images: generated scenes and entity images. Temporary images can be fetched for
 * 24 hours; stored ones stay (billed per day) until they are deleted.
 */
class ImageManager {
  constructor(private readonly http: HttpClient) {}

  /** Images that can still be fetched, newest first, plus the organization's storage summary. */
  async list(options: ListImagesOptions = {}): Promise<ImageList> {
    return this.http.request("GET", "/v1/images", {
      query: {
        limit: options.limit,
        before: options.before,
        kind: options.kind,
        stored: options.stored,
        session_id: options.sessionId,
      },
      failure: "Failed to list images",
    });
  }

  /** One image, with a fresh link. */
  async get(imageId: string): Promise<StoredImage> {
    return this.http.request("GET", `/v1/images/${encode(imageId)}`, { failure: "Failed to get image" });
  }

  /**
   * Keep a temporary image until it is deleted (billed per day while stored). Only possible within 24 hours
   * of the image being generated; storing a stored image again changes nothing.
   */
  async store(imageId: string): Promise<StoredImage> {
    return this.http.request("POST", `/v1/images/${encode(imageId)}/store`, {
      failure: "Failed to store image",
      retry: true,
    });
  }

  /** Delete a scene image now; its storage stops being billed. Entity images are deleted with their entity. */
  async delete(imageId: string): Promise<void> {
    await this.http.request("DELETE", `/v1/images/${encode(imageId)}`, { failure: "Failed to delete image" });
  }
}
