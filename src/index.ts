import { MemeClient, MemeClientConfig } from './client/BaseClient';
import { KeysAPI } from './api/keys';
import { MemesAPI } from './api/memes';
import { TemplatesAPI } from './api/templates';
import type { Health, Liveness, RateLimit, RenderOptions, RenderedMeme, TemplateId } from './types';

/** Client for the Meme Generator API. */
export class MemeGenerator {
  /** The underlying HTTP client. */
  public readonly client: MemeClient;
  /** Meme rendering. */
  public readonly memes: MemesAPI;
  /** Template catalogue and blank images. */
  public readonly templates: TemplatesAPI;
  /** API key issuance and management. */
  public readonly keys: KeysAPI;

  /** Creates a client. Every option is optional, including the API key. */
  constructor(config: MemeClientConfig = {}) {
    this.client = new MemeClient(config);
    this.memes = new MemesAPI(this.client);
    this.templates = new TemplatesAPI(this.client);
    this.keys = new KeysAPI(this.client);
  }

  /** API key in use. Assign to switch keys; assign `undefined` to send keyless requests. */
  get apiKey(): string | undefined {
    return this.client.apiKey;
  }
  set apiKey(key: string | undefined) {
    this.client.apiKey = key;
  }

  /** Quota reported by the most recent response, or `undefined` before the first request. */
  get rateLimit(): RateLimit | undefined {
    return this.client.rateLimit;
  }

  /** Renders a captioned meme. Shorthand for `memes.render()`. */
  render<T extends TemplateId>(options: RenderOptions<T>): Promise<RenderedMeme> {
    return this.memes.render(options);
  }

  /** Checks that the API process is running. Resolves with status `ok`; throws if it cannot be reached. */
  async live(): Promise<Liveness> {
    return this.client.json<Liveness>('GET', '/health/live');
  }

  /** Reports whether the API is ready. Resolves with status `unavailable` instead of throwing when it is not. */
  async health(): Promise<Health> {
    return (await this.client.request('GET', '/health/ready', { allow: [503] })).json() as Promise<Health>;
  }
}

export default MemeGenerator;
export { MemeClient, MemeAPIError } from './client/BaseClient';
export { KeysAPI } from './api/keys';
export { MemesAPI } from './api/memes';
export { TemplatesAPI } from './api/templates';
export { TEMPLATE_CAPTION_COUNTS, TEMPLATE_IDS } from './types';
export type * from './types';
