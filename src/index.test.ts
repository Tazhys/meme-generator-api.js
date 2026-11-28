import { describe, expect, it, vi } from 'vitest';
import { MemeAPIError, MemeGenerator } from './index';

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

/** A MemeGenerator whose fetch answers from a queue and records each call. */
function setup(responses: Response[], config = {}) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (url: any, init: any) => {
    calls.push({ url: String(url), method: init.method, headers: init.headers, body: init.body && JSON.parse(init.body) });
    return responses.shift()!;
  });
  return { api: new MemeGenerator({ baseURL: 'https://api.test/', retryDelay: 0, fetch: fetch as any, ...config }), calls };
}
const json = (status: number, body: unknown, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

describe('MemeGenerator', () => {
  it('renders a meme with the key, body and cache outcome', async () => {
    const image = new Response(new Uint8Array([1, 2, 3]), {
      headers: { 'Content-Type': 'image/jpeg', 'X-Cache': 'MISS', 'RateLimit-Limit': '30', 'RateLimit-Remaining': '29', 'RateLimit-Reset': '60' },
    });
    const { api, calls } = setup([image], { apiKey: 'mga_test' });
    const meme = await api.render({ templateId: 'drake-hotline-bling', captions: ['a', 'b'], format: 'jpeg' });
    expect(calls[0]).toMatchObject({
      url: 'https://api.test/v1/memes', method: 'POST',
      body: { templateId: 'drake-hotline-bling', captions: ['a', 'b'], format: 'jpeg' },
    });
    expect(calls[0].headers['X-API-Key']).toBe('mga_test');
    expect(meme).toEqual({ data: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg', format: 'jpeg', cache: 'MISS' });
    expect(api.rateLimit).toEqual({ limit: 30, remaining: 29, resetSeconds: 60 });
  });

  it('defaults to png and sends no key when none is set', async () => {
    const { api, calls } = setup([new Response(new Uint8Array([9]), { headers: { 'Content-Type': 'image/png' } })]);
    const meme = await api.render({ templateId: 'x', captions: ['a'] });
    expect(calls[0].body).toMatchObject({ format: 'png' });
    expect(calls[0].headers).not.toHaveProperty('X-API-Key');
    expect(meme.cache).toBeUndefined();
  });

  it('turns validation errors into MemeAPIError with issues', async () => {
    const issues = [{ path: ['captions'], message: 'This template needs 2 captions' }];
    const { api } = setup([json(422, { error: { code: 'invalid_request', message: 'Invalid meme request.', issues } })]);
    const error = await api.render({ templateId: 'x', captions: ['a'] }).catch(e => e);
    expect(error).toBeInstanceOf(MemeAPIError);
    expect(error).toMatchObject({ status: 422, code: 'invalid_request', message: 'Invalid meme request.', issues });
  });

  it('does not retry a rate limit and reports when to try again', async () => {
    const { api, calls } = setup([json(429, { error: { code: 'rate_limited', message: 'Slow down.' } }, { 'RateLimit-Limit': '10', 'RateLimit-Remaining': '0', 'RateLimit-Reset': '42' })]);
    const error = await api.templates.list().catch(e => e);
    expect(calls).toHaveLength(1);
    expect(error).toMatchObject({ status: 429, retryAfter: 42 });
  });

  it('retries server errors, then succeeds', async () => {
    const template = { id: 'x', name: 'X', source: '/s', preview: '/p', width: 1, height: 1, captions: ['a'] };
    const busy = () => json(503, { error: { code: 'renderer_busy', message: 'Busy.' } }, { 'Retry-After': '0' });
    const { api, calls } = setup([busy(), busy(), json(200, { templates: [template] })]);
    expect(await api.templates.get('x')).toEqual(template);
    expect(calls).toHaveLength(3);
  });

  it('gives up after the configured retries', async () => {
    const { api, calls } = setup([json(500, {}), json(500, {})], { retries: 1 });
    expect(await api.templates.list().catch(e => e)).toMatchObject({ status: 500, code: 'http_error' });
    expect(calls).toHaveLength(2);
  });

  it('requests, inspects and revokes keys', async () => {
    const { api, calls } = setup([
      json(201, { key: 'mga_new', expiresInSeconds: 7776000, requestsPerMinute: 30 }),
      json(200, { expiresInSeconds: 7775990, tier: 'anonymous', requestsPerMinute: 30 }),
      new Response(null, { status: 204 }),
    ]);
    const issued = await api.keys.request();
    expect(calls[0].headers['X-Key-Request']).toBe('create');
    expect(api.apiKey).toBeUndefined();
    api.apiKey = issued.key;
    expect((await api.keys.current()).tier).toBe('anonymous');
    expect(calls[1].headers['X-API-Key']).toBe('mga_new');
    await api.keys.revoke();
    expect(calls[2]).toMatchObject({ method: 'DELETE', url: 'https://api.test/v1/keys/current' });
    expect(api.apiKey).toBeUndefined();
  });

  it('reports an unready API without throwing', async () => {
    const { api, calls } = setup([json(503, { status: 'unavailable', cache: 'degraded' })]);
    expect(await api.health()).toEqual({ status: 'unavailable', cache: 'degraded' });
    expect(calls).toHaveLength(1);
  });

  it('checks liveness', async () => {
    const { api, calls } = setup([json(200, { status: 'ok' })]);
    expect(await api.live()).toEqual({ status: 'ok' });
    expect(calls[0].url).toBe('https://api.test/health/live');
  });

  it('builds template image URLs without a request', () => {
    const { api, calls } = setup([]);
    expect(api.templates.imageURL('drake hotline')).toBe('https://api.test/v1/templates/drake%20hotline/image');
    expect(calls).toHaveLength(0);
  });
});

describe('template IDs', () => {
  it('lists known IDs and still accepts new ones', async () => {
    const { TEMPLATE_IDS } = await import('./index');
    expect(TEMPLATE_IDS).toContain('drake-hotline-bling');
    expect(new Set(TEMPLATE_IDS).size).toBe(TEMPLATE_IDS.length);
    const known: import('./index').TemplateId = 'drake-hotline-bling';
    const future: import('./index').TemplateId = 'a-template-added-later';
    // @ts-expect-error a number is not a template ID
    const wrong: import('./index').TemplateId = 1;
    expect([known, future, wrong]).toHaveLength(3);
  });
});

describe('caption counts', () => {
  it('types captions by template', async () => {
    const { TEMPLATE_CAPTION_COUNTS, TEMPLATE_IDS } = await import('./index');
    expect(TEMPLATE_CAPTION_COUNTS['drake-hotline-bling']).toBe(2);
    expect(TEMPLATE_IDS).toHaveLength(Object.keys(TEMPLATE_CAPTION_COUNTS).length);
    const ok = () => new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png' } });
    const { api } = setup([ok(), ok(), ok(), ok(), ok()]);
    const dynamicId: string = 'drake-hotline-bling';
    const dynamicCaptions: string[] = ['a', 'b'];
    await api.render({ templateId: 'drake-hotline-bling', captions: ['a', 'b'] });
    await api.render({ templateId: 'a-template-added-later', captions: ['a', 'b', 'c'] });
    await api.render({ templateId: dynamicId, captions: dynamicCaptions });
    // @ts-expect-error this template needs two captions
    await api.render({ templateId: 'drake-hotline-bling', captions: ['a'] });
    // @ts-expect-error this template needs two captions
    await api.memes.render({ templateId: 'drake-hotline-bling', captions: ['a', 'b', 'c'] });
  });
});
