import type { MemeClient } from '../client/BaseClient';
import type { IssuedKey, KeyInfo } from '../types';

/** API key issuance and management. */
export class KeysAPI {
  constructor(private readonly client: MemeClient) { }

  /**
   * Requests a new anonymous key. The API issues one per network every 24 hours.
   * The client does not start using the key by itself; set `apiKey` to use it.
   * @returns The secret, which is shown only once.
   */
  async request(): Promise<IssuedKey> {
    return this.client.json<IssuedKey>('POST', '/v1/keys', { headers: { 'X-Key-Request': 'create' } });
  }

  /**
   * Describes the key the client is using.
   * @throws {MemeAPIError} With status 401 if no valid key is set.
   */
  async current(): Promise<KeyInfo> {
    return this.client.json<KeyInfo>('GET', '/v1/keys/current');
  }

  /** Permanently revokes the key the client is using and clears it from the client. */
  async revoke(): Promise<void> {
    await this.client.request('DELETE', '/v1/keys/current');
    this.client.apiKey = undefined;
  }
}
