# meme-generator-api.js

A TypeScript client for the [Meme Generator API](https://mga.bbt.gg). Pick a template, pass captions, get an image back. It has no dependencies and works in Node 18+ and in browsers.

## Installation

```sh
npm install meme-generator-api.js
```

## Usage

```ts
import { writeFile } from "node:fs/promises";
import { MemeGenerator } from "meme-generator-api.js";

const api = new MemeGenerator({ apiKey: process.env.MEME_API_KEY }); // the key is optional

const meme = await api.render({
  templateId: "drake-hotline-bling",
  captions: ["Writing the same request twice", "Using a client library"]
});
await writeFile("meme.png", meme.data);
```

`meme.data` is a `Uint8Array`, with `contentType`, `format` and `cache` (`HIT`, `MISS` or `BYPASS`) alongside it. Pass `format: "jpeg"` for a JPEG.

### Templates

Each template lists its caption slots. Send exactly one caption per slot, in order.

```ts
const templates = await api.templates.list();
for (const template of templates) {
  console.log(template.id, template.captions.length, "captions");
}

const drake = await api.templates.get("drake-hotline-bling");
const blankJpeg = await api.templates.image("drake-hotline-bling");
const url = api.templates.imageURL("drake-hotline-bling"); // no request made
```

Template IDs are typed. `templateId` autocompletes the IDs known when the package was built and still accepts any string, since the API can add templates later. Use `KnownTemplateId` for the strict union, and `TEMPLATE_IDS` for the list at runtime.

```ts
import { TEMPLATE_IDS, type KnownTemplateId } from "meme-generator-api.js";

const isKnown = (id: string): id is KnownTemplateId =>
  (TEMPLATE_IDS as readonly string[]).includes(id);
```

Caption counts are typed too. For a known template, `captions` must be a tuple of the right length, so a missing or extra caption is a compile error. An ID the package does not know takes any string array.

```ts
await api.render({ templateId: "drake-hotline-bling", captions: ["one", "two"] }); // ok
await api.render({ templateId: "drake-hotline-bling", captions: ["one"] });        // type error

// Captions built at runtime: check the count, then assert the type.
import { TEMPLATE_CAPTION_COUNTS, type CaptionsFor } from "meme-generator-api.js";

const id = "drake-hotline-bling";
if (input.length === TEMPLATE_CAPTION_COUNTS[id]) {
  await api.render({ templateId: id, captions: input as CaptionsFor<typeof id> });
}
```

Run `npm run generate` to refresh the IDs and counts from the API.

### In a Discord bot

```ts
import { AttachmentBuilder } from "discord.js";

const meme = await api.render({
  templateId: "drake-hotline-bling",
  captions: ["Tabs", "Spaces"]
});
await interaction.reply({
  files: [new AttachmentBuilder(Buffer.from(meme.data), { name: "meme.png" })]
});
```

## API keys and limits

A key is optional. Limits are counted over 60 seconds.

| Access                          | Requests per minute    |
| ------------------------------- | ---------------------- |
| No key                          | 10, shared per network |
| Anonymous key                   | 30                     |
| Key linked to a Discord account | 120                    |

Request an anonymous key from code (one per network every 24 hours, valid for 90 days), or sign in at [mga.bbt.gg/account](https://mga.bbt.gg/account) to create account keys.

```ts
const issued = await api.keys.request();
console.log(issued.key); // shown once, so store it
api.apiKey = issued.key;

const info = await api.keys.current(); // { tier, requestsPerMinute, expiresInSeconds }
await api.keys.revoke(); // deletes the key and clears it from the client
```

After any request, `api.rateLimit` holds the latest `{ limit, remaining, resetSeconds }`.

## Errors

Error responses throw a `MemeAPIError` with the HTTP `status`, the API's `code` and `message`, and `issues` for validation problems. Network failures and timeouts are thrown unchanged.

```ts
import { MemeAPIError } from "meme-generator-api.js";

try {
  await api.render({
    templateId: "drake-hotline-bling",
    captions: ["only one"]
  });
} catch (error) {
  if (error instanceof MemeAPIError && error.status === 429) {
    console.log(`Rate limited, retry in ${error.retryAfter}s`);
  } else if (error instanceof MemeAPIError) {
    console.log(error.code, error.message, error.issues);
  } else {
    throw error;
  }
}
```

Server errors (5xx) are retried, twice by default, honouring `Retry-After`. Rate-limit responses (429) are never retried; `retryAfter` says how long to wait.

## Configuration

```ts
const api = new MemeGenerator({
  apiKey: "mga_...", // optional
  baseURL: "https://mga.bbt.gg", // point at your own instance
  timeout: 15000, // milliseconds
  retries: 2, // for 5xx responses
  retryDelay: 500, // milliseconds, doubled each retry
  headers: {}, // extra request headers
  fetch: customFetch // replacement fetch implementation
});
```

`api.health()` reports whether the API is ready without throwing when it is not. `api.live()` checks only that the process is running.

The Discord account endpoints (`/v1/account`) use a browser sign-in cookie and are not part of this client.

## Development

```sh
npm install
npm test
npm run build
```

## License

MIT. See the [privacy notice](https://mga.bbt.gg/privacy) and [terms](https://mga.bbt.gg/terms) for the hosted service.
