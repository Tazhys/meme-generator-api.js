import type { CaptionsFor, TemplateId } from './templateIds';

/** Image formats the API can render. */
export type MemeFormat = 'png' | 'jpeg';

/** A request to render a meme. */
export interface RenderOptions<T extends TemplateId = TemplateId> {
  /** Template ID from `templates.list()`, such as `drake-hotline-bling`. */
  templateId: T;
  /** One caption per slot, in the order the template lists them. Up to 120 characters each. The length is checked for known templates. */
  captions: CaptionsFor<T>;
  /** Output format. Defaults to `png`. */
  format?: MemeFormat;
}

/** A rendered meme. */
export interface RenderedMeme {
  /** Image bytes. In Node, `Buffer.from(meme.data)` gives a Buffer. */
  data: Uint8Array;
  /** MIME type of the image: `image/png` or `image/jpeg`. */
  contentType: string;
  /** Format of the image. */
  format: MemeFormat;
  /** Whether the image came from the API's cache. */
  cache: 'HIT' | 'MISS' | 'BYPASS' | undefined;
}

/** A meme template and its caption slots. */
export interface Template {
  /** Identifier used as `templateId`. */
  id: TemplateId;
  /** Display name. */
  name: string;
  /** Path of the blank image on the API. */
  source: string;
  /** Path of the preview image on the API. */
  preview: string;
  /** Width of the image in pixels. */
  width: number;
  /** Height of the image in pixels. */
  height: number;
  /** Example text for each caption slot. Its length is the number of captions required. */
  captions: string[];
}

/** Access level of an API key. */
export type KeyTier = 'anonymous' | 'account';

/** A newly issued anonymous key. The secret is only returned once. */
export interface IssuedKey {
  /** The secret key. Store it; it cannot be recovered. */
  key: string;
  /** Seconds until the key expires. */
  expiresInSeconds: number;
  /** Requests allowed per minute with this key. */
  requestsPerMinute: number;
}

/** Details of the key the client is using. */
export interface KeyInfo {
  /** Seconds until the key expires. */
  expiresInSeconds: number;
  /** `anonymous`, or `account` once linked to a Discord account. */
  tier: KeyTier;
  /** Requests allowed per minute with this key. */
  requestsPerMinute: number;
}

/** Quota reported by the API's rate-limit headers. */
export interface RateLimit {
  /** Requests allowed in the current window. */
  limit: number;
  /** Requests left in the current window. */
  remaining: number;
  /** Seconds until the window resets. */
  resetSeconds: number;
}

/** Readiness of the API. */
export interface Health {
  /** `ready` when the API can serve requests. */
  status: 'ready' | 'unavailable';
  /** State of the image cache. */
  cache: string;
}

/** Liveness of the API process. */
export interface Liveness {
  /** Always `ok` when the process answers. */
  status: 'ok';
}

/** A field-level problem in a rejected request. */
export interface ErrorIssue {
  /** Location of the problem in the request body. */
  path: (string | number)[];
  /** What is wrong. */
  message: string;
}

export type { MemeClientConfig, RequestOptions } from '../client/BaseClient';
export { TEMPLATE_CAPTION_COUNTS, TEMPLATE_IDS } from './templateIds';
export type { CaptionsFor, KnownTemplateId, TemplateId } from './templateIds';
