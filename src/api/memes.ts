import type { MemeClient } from '../client/BaseClient';
import type { MemeFormat, RenderOptions, RenderedMeme, TemplateId } from '../types';

/** Meme rendering. */
export class MemesAPI {
  constructor(private readonly client: MemeClient) { }

  /**
   * Renders a captioned meme.
   * @param options Template, captions and optional format.
   * @returns The image bytes and their type.
   * @throws {MemeAPIError} With code `invalid_request` and `issues` if the template or captions are rejected.
   */
  async render<T extends TemplateId>(options: RenderOptions<T>): Promise<RenderedMeme> {
    const format: MemeFormat = options.format ?? 'png';
    const response = await this.client.request('POST', '/v1/memes', {
      body: { templateId: options.templateId, captions: options.captions, format },
      headers: { Accept: `image/${format}, application/json` },
    });
    const cache = response.headers.get('X-Cache');
    return {
      data: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get('Content-Type')?.split(';')[0] ?? `image/${format}`,
      format,
      cache: cache === 'HIT' || cache === 'MISS' || cache === 'BYPASS' ? cache : undefined,
    };
  }
}
