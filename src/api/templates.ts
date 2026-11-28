import type { MemeClient } from '../client/BaseClient';
import type { Template, TemplateId } from '../types';

/** Template catalogue and blank images. */
export class TemplatesAPI {
  constructor(private readonly client: MemeClient) { }

  /** Lists every template with its caption slots. */
  async list(): Promise<Template[]> {
    return (await this.client.json<{ templates: Template[] }>('GET', '/v1/templates')).templates;
  }

  /**
   * Finds one template by ID. This fetches the full list, so call `list()` once if you need several.
   * @returns The template, or `undefined` if the ID is unknown.
   */
  async get(id: TemplateId): Promise<Template | undefined> {
    return (await this.list()).find(template => template.id === id);
  }

  /** Absolute URL of a template's blank JPEG. No request is made. */
  imageURL(id: TemplateId): string {
    return this.client.url(`/v1/templates/${encodeURIComponent(id)}/image`);
  }

  /**
   * Downloads a template's blank JPEG.
   * @throws {MemeAPIError} With status 404 if the ID is unknown.
   */
  async image(id: TemplateId): Promise<Uint8Array> {
    const response = await this.client.request('GET', `/v1/templates/${encodeURIComponent(id)}/image`, {
      headers: { Accept: 'image/jpeg, application/json' },
    });
    return new Uint8Array(await response.arrayBuffer());
  }
}
