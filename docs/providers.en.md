# Provider setup

[简体中文](providers.md) | [English](providers.en.md)

In **System One** settings, use an operation's tab in **Operations** to choose its primary model and fallback order. Open the provider component from DSH's **Components** list. Set its endpoint, credentials, and optional `timeoutMs` in **Connection settings**, or check **Models and capabilities** for supported inputs and saved routes. The same connection settings apply wherever that instance is used.

Each model shows where it appears in saved routes, for example **Locate · Primary model** or **Locate · Fallback 2**. Fallback numbers follow the full route across providers. Models absent from saved routes show **Not selected**. The bundled component rows provide these settings pages. Changing a row's provider instance `id` keeps the same page; a separately added component row needs its own settings contribution.

An enabled operation can use a per-call `model: { provider, model }` instead of its route. Each model gets its full timeout budget, including capability checks and HTTP requests. Timeout precedence is per-call `timeoutMs`, the selected provider's timeout setting, then that provider's default. Leave the setting blank to use the default. Allow more time for local CPU inference and cold starts. See [Fallback models](api.en.md#fallback-models).

| Provider | Models | Default timeout | Default base URL | Credential reference |
| --- | --- | ---: | --- | --- |
| `typesafe` | `jev-latest`, `jev-preview`, `jev-1.16.0`, `jev-1.14.0`, `jev-1.13.0` | 800 ms | `https://api.typesafe.ai` | `TYPESAFE_API_KEY` |
| `laya` | `auto`, `english`, `multilingual`, `typed-decisions` | 800 ms | `http://127.0.0.1:8000` | Optional `LAYA_API_KEY` |
| `sensenova` | `SenseNova-Decision` (local, opt-in) | 120,000 ms | `http://127.0.0.1:18777` | None |
| `chinese-decision` | `chinese-decision` (desktop, opt-in) | 10,000 ms | `http://127.0.0.1:8787` | None |
| `meragpt` | `decider-1`, `decider-1.1` | 10,000 ms | `https://meragpt.com` | `MERAGPT_API_KEY` |
| `liquid` | `d1.2`, `d1.2-ultra`, `d1.3`, `d1.3-ultra` | 10,000 ms | `https://api.liquid.ai/decisions` | `LIQUID_API_KEY` |
| `nace` | `drex-max-v2` (hosted) | 60,000 ms | `https://console.nace.ai` | `NACE_API_KEY` |
| `cloudflare` | `clef`, `clef-flash`, `clef-omni` | 800 ms | `https://api.cloudflare.com/client/v4` | `CLOUDFLARE_API_TOKEN` |

`jev-1.16.0`, `jev-1.14.0`, and `jev-1.13.0` are version-pinned IDs. `jev-latest` points to the newest stable release, while `jev-preview` points to the newest release; TypeSafe can move either alias over time. Choose a version ID when you need a fixed model. See TypeSafe's [model catalog](https://docs.typesafe.ai/models).

This project maintains provider model catalogs and capabilities explicitly; it does not overwrite them at runtime. When following an upstream update, verify model IDs, input formats, and limits against the official changelog, model page, or schema, then update that provider's model catalog, capability declaration, transport fixtures, and bilingual docs. A dynamic alias follows a model name, not its newly added capabilities. Mutable upstream pricing is outside the product contract.

Providers resolve keys through DSH credentials when available, otherwise through the process environment. Keys are never displayed. On a provider component's settings page, enter the API key and press Save with the connection details to store it in DSH credentials; saving with the field blank keeps the existing key. The page marks a setting as overridden only when it differs from the package default, and Reset writes the package default back. Independent provider plugins support custom registration and credential names through `id` and `apiKeyEnv`.

## Filter and test models

Under Operations → Decision, combine filters such as Free route and Image before choosing a default or fallback model. After saving provider settings, the workspace owner can select a model and confirm a connection test using synthetic data. Hosted providers may charge for the request.

Filters narrow the menus without changing saved selections. All selected conditions must match. Multi-select lists models that declare this capability. For custom Liquid endpoints, confirm multi-select support with the operator. Connection tests on those endpoints send only the three original question types. Free routes are fixed zero-price OpenRouter routes. Local deployment means the provider supports local hosting; the configured endpoint determines where requests go. Locate compatibility requires the same model on the same provider instance. With an input filter such as Video also selected, both operations must accept that input.

The test targets the selected decision model without fallback. It shows results by primitive and elapsed time. The executed model and cost remain unknown if the provider omits them. A configured credential does not imply authentication succeeded. The host must support owner verification.

## Local deployment scope

See [local services and live validation](testing.en.md) for setup, probes, and validation boundaries.

Laya provides an [official local HTTP server](https://github.com/NandhaKishorM/laya) compatible with this plugin's `/v1/systemone` transport. Laya 0.5.13 passed the Chinese multilingual probe on CPU. Cloudflare publishes [Clef-flash weights and decision inference code](https://huggingface.co/Cloudflare/clef-flash). Local inference requires both the backbone and the joint schema head; a generic chat server does not implement that decision interface. The repository's local wrapper mirrors the Workers AI REST route, so the same `cloudflare` provider can use it by pointing `baseURL` at the local service. Local Clef inference and the Cloudflare Workers AI endpoint require separate validation.

TypeSafe's [public setup instructions](https://docs.typesafe.ai/introduction/quickstart) describe a hosted API. Its [model documentation](https://docs.typesafe.ai/models) does not provide a deployable local Jev release. This project validates TypeSafe through real hosted calls and does not count protocol fixtures as local Jev inference.

### SenseNova Decision 4B

1. On the machine running DSH, prepare the dependencies and weights using the [official SenseNova setup guide](https://github.com/OpenSenseNova/SenseNova-Decision/blob/main/docs/en/build.md). From the upstream checkout, [start the HTTP service](https://github.com/OpenSenseNova/SenseNova-Decision/blob/main/docs/en/api.md#start-the-service): for release GGUF weights, run `./run.sh --api` on Linux/macOS or `.\run.cmd --api` in Windows PowerShell; use the Safetensors command in the same guide for PyTorch. For MP4 input, follow the [video tools setup](https://github.com/OpenSenseNova/SenseNova-Decision/blob/main/docs/en/build.md#video-tools). A Q4 checkpoint requires a compatible runtime adaptation.
2. Once the server is ready, enable **SenseNova** from **System One → Components**. The bundled `system1-sensenova` row is disabled by default; in a headless profile, set `disabled: false` on that row. Keep provider ID `sensenova` and base URL `http://127.0.0.1:18777` unless you need another loopback port. `baseURL` accepts a loopback HTTP(S) origin without credentials, a path, a query, or a fragment. Leave `timeoutMs` at `120000` to start. DSH connects to the already running server; it does not launch or manage it.
3. In **Operations → Decision** or **Operations → Locate**, select **SenseNova Decision 4B** (`SenseNova-Decision`) for the operation you want to use. Keep the route's fallbacks local too if the source should stay on the machine. See [video Locate](locate.en.md#locate-an-event-in-one-video) and the [local probe](testing.en.md#sensenova-local-probe).

Decision accepts text or JSON state with optional JPEG/PNG images or one MP4. Use separate calls for images and video. `box` takes exactly one image. The adapter batches one independent `noul` per `multi_choice` option, selects those with a probability of at least 0.5, and marks the Decision result as approximate. Expanded questions count toward a 256-question limit. Locate returns a single predicted box or time interval. For named fields grounded in source text, use [Extract with Liquid](extract.en.md).

### Chinese Decision

Follow the [upstream deployment guide](https://github.com/yanqiangmiffy/chinese-decision#readme) to start a server that exposes `POST /v1/systemone`. In DSH Tauri, enable **Chinese Decision** under **Plugins → System One → Components**, then save the server base URL (default: `http://127.0.0.1:8787`). Choose **Chinese Decision** as a primary or fallback under **Operations → Decision**. The desktop exposes one `chinese-decision` model and uses whichever checkpoint the server loads. You can change weights without editing the route.

In a standalone Cordis host, mount `dsh-system1/providers/chinese-decision` explicitly. It defaults to `chinese-decision-0.8b`. For a 2B or 4B deployment, set `model` in both the component config and the request to the matching checkpoint ID. See [chinese-decision.mjs](../examples/chinese-decision.mjs).

The provider supports text `noul`, `choice`, and `score`: up to 64 questions per request and 2–26 choices or plain-text score levels per question. The compiled prompt for each question, including shared state, can contain up to 16,384 tokens. The default timeout is 10 seconds; measure heavier batches before increasing it. Evaluate on your own Chinese inputs offline or in shadow mode before routing production traffic.

### Jev images, Box, and long context

The public request has resource-safety ceilings of 16 items per attachment type, 16 MiB per item, and 64 MiB total decoded across all attachments; model capabilities may be stricter. Jev supports up to four PNG/JPEG images, 16 MiB each and 16 MiB total. Both width and height must be 280–1568 pixels. Enlarge or pad smaller images before sending. The provider encodes them as TypeSafe `assets` and automatically sends the `TypeSafe-Danger-Zone-Images` header. TypeSafe labels images and Box experimental; their format, limits, and accuracy may change between releases. The plugin exposes `box` on Jev 1.16, 1.14, and `jev-preview`; its four edges are normalized coordinates from 0 to 1. Set `longContext: true` to opt into 262k tokens. The default remains 64k per request and 32k per question. See TypeSafe's [image guide](https://docs.typesafe.ai/images), [Box guide](https://docs.typesafe.ai/primitives/box), and [context limits](https://docs.typesafe.ai/models#long-context).

## Nace.AI Drex

Save the API key on the `nace` provider settings page under the `NACE_API_KEY` credential reference. If DSH credentials are unavailable, the plugin reads the process environment variable of the same name. At the official API root, `https://console.nace.ai`, the first model offered for new Nace routes is `drex-max-v2`; the service-wide default stays TypeSafe `jev-latest`. See Nace's [authentication guide](https://console.nace.ai/docs/drex/guides/authentication) to create or rotate keys.

| Hosted model | Questions per request | Token limit | Images |
| --- | ---: | --- | --- |
| `drex-max-v2` | 512 | 262,144 for the whole request, including state, all questions, images, and formatting | Up to 8 |

At the official endpoint, saved `drex-max-v1.2`, `drex-max-v1.1`, `drex-max-finance`, `drex-v2.0`, and other [retired IDs](https://console.nace.ai/docs/drex/reference/models#retired-models) still work. The plugin leaves settings intact, sends the pinned successor `drex-max-v2`, and records the model returned by Nace as the executed model. Those IDs are one effective route: they do not provide independent fallbacks or separate Finance capacity. Check your effective image route and recalibrate thresholds against Max v2 if needed.

When `baseURL` points to a compatible deployment, use its original catalog: `drex-v2.0` (text only), `drex-max-v1.1`, and `drex-max-finance`. The plugin sends the selected ID unchanged.

Drex may round each probability in a `choice` or `score` distribution to four decimal places, so the entries can add up slightly above or below 1. DSH renormalizes totals only within the maximum error from that per-entry rounding; larger deviations follow the regular answer validation rules.

`drex-max-v2` accepts PNG, JPEG, and WebP (up to eight images, 16 MiB each, 32 MiB total, and 40 megapixels per image). Each question allows up to 255 `choice` options or `score` levels. Nace enforces the token limits in the table.

Nace limits the serialized UTF-8 JSON body to 4 MiB, counting `state`, `questions`, and non-empty `images`, but not the top-level `model`. Small images stay inline; when inline images would exceed the body limit, the adapter uploads only enough images to fit and sends account-level file references. The upload endpoint does not use a workspace. The adapter attempts to delete uploads after inference; if cleanup fails, Nace keeps account-level uploads for 24 hours by default. Removed files can take up to 35 days to disappear from backups. Avoid this provider path for images that policy does not allow to be temporarily uploaded. See Nace's [model catalog](https://console.nace.ai/docs/drex/reference/models), [request limits](https://console.nace.ai/docs/drex/reference/limits), [Drex Max image guide](https://console.nace.ai/docs/drex/guides/drex-max), and [data retention policy](https://console.nace.ai/docs/perception/data-retention).

For example, choose Nace per call without changing the service default:

```ts
const result = await ctx.system1.decide({
  model: { provider: 'nace', model: 'drex-max-v2' },
  state: 'A customer says a refund has been pending for two weeks.',
  questions: {
    refund: { type: 'noul', instructions: 'Is the customer asking about a refund?' },
  },
})
```

For hosted image input, select `drex-max-v2` and use the shared request `images` field:

```ts
const result = await ctx.system1.decide({
  model: { provider: 'nace', model: 'drex-max-v2' },
  state: 'Inspect Image 1.',
  images: [{ mediaType: 'image/jpeg', data: photoBase64 }],
  questions: {
    damaged: { type: 'noul', instructions: 'Does Image 1 show a damaged item?' },
  },
})
```

See [testing and live model validation](testing.en.md#nace-credentials-and-live-probe) before sending a real request.

### Locate text or image regions

The same connection supports [Locate](locate.en.md): `drex-max-locate` finds text passages (up to 28,000 Unicode code points), and `drex-max-box` finds regions in one PNG, JPEG, or WebP (up to 4,000,000 characters in its inline data URL). Both allow up to 4,000 code points of instructions after trimming. Nace enforces the 32,768-token encoded-input limit. The dedicated endpoints do not upload temporary files. Nace’s official endpoints support Zero-retention accounts and do not log or store instructions, source text, or images. An OAuth access token without the `inference` scope receives `403`. A deployment that does not offer the operation returns `503`. A `403` stops fallback as soon as the status arrives. See the [Nace Locate and Box guide](https://console.nace.ai/docs/drex/guides/locate-and-box).

## meraGPT Decider 1.1

Save your API key on the `meragpt` settings page under `MERAGPT_API_KEY`. The default API root is `https://meragpt.com`; override it with `baseURL`. Choose `decider-1` to follow the latest 1.x release, or `decider-1.1` to pin the model. The provider also accepts `sd-1` and `state-decider-1` as aliases for `decider-1`.

Decider supports `noul`, `choice`, and `score`. Send up to 64 questions, with up to 255 `choice` options or 32 `score` levels per question. The state and any one question share a 32,768-token budget, including images. You can attach up to eight PNG, JPEG, or WebP images of at most 8 MB (8,000,000 bytes) each.

The API uses prepaid credit. Check your balance before inference; HTTP 402 indicates insufficient credit. See the [Decider API](https://meragpt.com/docs/decider) and [meraGPT live probe](testing.en.md#meragpt-credentials-and-live-probe).

## Liquid AI

Save your API key on the `liquid` settings page under `LIQUID_API_KEY`. The default `baseURL` is `https://api.liquid.ai/decisions`. Include the compatible path prefix in custom base URLs; the plugin appends `/v1/systemone`. Decision supports `d1.3`, `d1.3-ultra`, `d1.2`, and `d1.2-ultra`, with a default timeout of 10,000 ms.

These decision models support `noul`, `choice`, `multi_choice`, and `score`. Multi-select uses Liquid's documented [`choice` with `multiple: true`](https://docs.liquid.ai/lfm/models/d1#pick-several-options). Send up to 128 questions; the shared state and media plus any one question can use up to 65,536 tokens. A request can include up to eight PNG/JPEG/WebP images and up to eight WAV/MP3 clips, with up to 300 seconds of audio total. Keep the whole JSON body, including encoded attachments, under 4.5 MB (4,500,000 bytes). For formats and backend limits, see the [Liquid API reference](https://docs.liquid.ai/lfm/models/d1).

See [the probe and model-specific live results](testing.en.md#liquid-ai-live-probe).

### Locate text or image regions

All four Liquid models above support text and image [Locate](locate.en.md). A Locate request returns up to 16 matches and reports when there may be more. The text portion is limited to 250,000 UTF-8 bytes and the complete encoded JSON must stay under 4.5 MB. For one image, Liquid also enforces an aspect ratio of at most 100:1 and at most 10,000 patches of 32 × 32 pixels. Locate uses the same Liquid credentials, endpoint, and timeout as Decision. See the [Liquid Locate protocol](https://docs.liquid.ai/lfm/models/d1#typed-answers).

For named text, number, and date values, enable [Extract](extract.en.md) and choose one of the same Liquid models under the Extract route.

## Cloudflare Clef

Choose `clef` or `clef-flash` for text and images, or `clef-omni` for text, images, audio, and video. Sending video to Cloudflare-hosted Clef or Clef-flash returns HTTP 422.

Create an API token with Workers AI access and obtain your Account ID from Cloudflare. In the Cloudflare component, enter the Account ID and the token as the API key, then press Save. You can also set `CLOUDFLARE_ACCOUNT_ID` in the dsh process environment.

Keep the default API root for direct Cloudflare access. The plugin appends `/accounts/{accountId}/ai/run/@cf/cloudflare/{model}` and sends the short model name in the request body. The adapter also accepts the full identifiers `@cf/cloudflare/clef`, `@cf/cloudflare/clef-flash`, and `@cf/cloudflare/clef-omni`.

```ts
const result = await ctx.system1.decide({
  model: { provider: 'cloudflare', model: 'clef-flash' },
  state: 'The checkout page keeps returning errors.',
  questions: { urgent: { type: 'noul', instructions: 'Does this need immediate attention?' } },
  timeoutMs: 10000,
})
```

Cloudflare accepts up to 64 questions per request, with up to 255 `choice` options or 10 `score` levels per question. Question IDs are at most 100 characters and use letters, digits, underscores, dots, or hyphens. The context limit is 65,536 tokens for `clef`, 24,576 for `clef-flash`, and 64,000 for `clef-omni`; the backend may truncate long inputs, so control input size in your application. The shared `images` field supports PNG, JPEG, and WebP, with up to four images, 4 MiB per image, and 8 MiB total; the provider converts them to Cloudflare's base64 data URLs.

In the Clef family, `clef-omni` handles audio and video: audio uses `audio/wav` or `audio/mpeg`, up to four clips of 8 MiB each; video uses `video/mp4` or `video/webm`, up to two clips of 16 MiB each. Decoded audio and video share a 16 MiB limit. Cloudflare validates the 300-second audio and 60-second video duration limits; video is sampled at 2 fps. The image budget is separate. Pass each attachment as Base64 without a prefix; the provider adds the data URL prefix and sends top-level `audio` and `videos` fields. Other models are skipped before a request is sent, using the existing fallback chain. See the [Clef API](https://developers.cloudflare.com/workers-ai/models/clef/), [Clef-omni API](https://developers.cloudflare.com/workers-ai/models/clef-omni/), and [Workers AI REST setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/).

Cloudflare's public examples explicitly show `audio/mpeg` and `video/mp4`. This package maps WAV and WebM to `audio/wav` and `video/webm`, respectively, but those exact MIME values have not yet been validated against an account schema or live request. Validate WAV or WebM with a small sample before relying on it; MP3 and MP4 have official request examples.

The Omni capabilities above target Cloudflare's hosted API. A custom `baseURL` must implement the same model and media contract; the repository's local Clef test wrapper currently provides `clef-flash` only.

For embedding, create the provider directly. An optional `fetch` implementation supports custom transport or local protocol fixtures:

```ts
import { decideOperation } from 'dsh-system1'
import { createCloudflareProvider } from 'dsh-system1/providers/cloudflare'

const backend = createCloudflareProvider({
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? '',
  apiKey: process.env.CLOUDFLARE_API_TOKEN ?? '',
})
ctx.effect(() => ctx.system1.registerImplementation(decideOperation, 'cloudflare', backend))
```

See [testing and live model validation](testing.en.md#cloudflare-credentials) for creating credentials and running the live probe.

## Enable more decision providers

Enable a provider under **Components**, save its credentials or connection settings, then select a model in **Operations → Decision**. Model tags show deployment and supported inputs. The additional components start disabled; enabling one does not change saved routes.

### Google Gemini

Enable **Gemini** under **Components**, save your AI Studio API key in **Connection settings**, then select `gemini-decision-2` (or keep `gemini-decision-1` for existing thresholds) under **Operations → Decision**. Standalone hosts can set `GEMINI_API_KEY`. Google's [Decisions API](https://aistudio.google.com/docs/decisions-api) serves `noul`, `choice`, and `score`. Decision 2 uses the whole 0–1 range for `noul` and accounts for spread in `score` confidence. [Recalibrate thresholds](https://aistudio.google.com/docs/decisions-api#calibration-migration) before migrating.

The prior Decision 1 live probe covered text, PNG/JPEG/WebP, WAV/MP3, MP4/WebM, and PDF. Pass a PDF as `documents: [{ mediaType: 'application/pdf', data }]`, with Base64 `data`. See the [live probe results](testing.en.md#gemini-live-probe).

Requests go to Google. On the free tier, send only synthetic content or material you are allowed to share. If Gemini blocks the shared input under its content policy, DSH does not forward that input to a fallback.

### Self-hosted runtimes

Start a service you manage first, then enable its component and choose the matching model preset. The plugin does not download models. Use the server root without `/v1/systemone` when changing the port. Mount servers with distinct instance IDs to use them together.

| Component | Presets | Supported inputs |
| --- | --- | --- |
| [Ollama](https://docs.ollama.com/capabilities/decision) (`ollama`) | `tev1:0.8b`, `laya:322m-multilingual-bf16`, `nimble:9b-q4_K_M` | Text; tested on 0.40.21. Default port 11434 and timeout 180 s to allow for model loading |
| Ollama (`ollama`) | [`d3:2b-q8_0`](https://ollama.com/library/d3:2b-q8_0) | Text, PNG/JPEG/WebP; verified on Windows Ollama 0.40.21. Run `ollama pull d3:2b-q8_0` and select the matching preset |
| Ollama (`ollama`) | [`clef-flash-local:9b-q8_0`](#clef-flash-ollama-profile) | Text, PNG/JPEG/WebP; official Clef Flash Q8_0 weights with lower-memory settings |
| [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md#post-v1systemone-typesafe-compatible-system-one-api) (`llama-cpp`) | `d1-2b-gguf`, `d1-omni-2b-gguf` | Both: text, PNG/JPEG/WebP, MP4. Omni also accepts WAV. Tested with b12977 and matching projectors; put both FFmpeg and FFprobe on the server PATH |
| llama.cpp (`llama-cpp`) | `clef-omni-gguf` | Text, PNG/JPEG/WebP, WAV and MP4. Verified on b12977 with [IQ2_XXS weights and the matching BF16 projector](https://huggingface.co/PollardWeights/clef-omni-Pollard/tree/f410b0a36942ace2be3114f3ed0a40a67d044a50); put FFmpeg and FFprobe on the server PATH |
| [OmAI](https://huggingface.co/omlab/VLX-Decide-1.0-2B#serve-locally) (`omai`) | `vlx-decide-1.0-2b` (live-tested locally), `vlx-decide-1.0-27b` (protocol compatible) | Text, PNG/JPEG/WebP, MP4. Default port 8000 and timeout 180 s |
| [Hindsight](https://huggingface.co/hindsight-ai/hs-decide-1-flash/tree/1127) (`hindsight`) | `hs-decide-1-flash` | Text; English and Chinese verified on the official CPU Transformers server. Default port 18897; see [setup and probe](testing.en.md#hindsight-local-probe) |
| Self-hosted System One (`local-systemone`) | `LemonDecider-4B-v3.2` (inclusionAI) | Text/JSON and one PNG, JPEG or WebP. Verified with the original BF16 HTTP server on WSL CPU, port 18174; see [setup](testing.en.md#lemondecider-local-probe) |
| Self-hosted System One (`local-systemone`) | `compatible` | Text. Enter the server root and upstream model ID; that server must return System One answers for all three primitives |

Self-hosted endpoints default to loopback. To use a remote server you trust, enable **Allow a remote self-hosted endpoint** and configure HTTPS. To keep the input on this machine, use only models whose endpoints run on this machine, including fallbacks. The local deployment tag describes a supported deployment option, not the address configured for the instance.

Point the 27B preset at a server running the 27B weights. DSH checks that the response identifies itself as `VLX-Decide-1.0-27B`. If you started the server with a custom `--name`, enter that name as the **Server model ID**. [OmAI's reference 27B setup](https://huggingface.co/omlab/VLX-Decide-1.0-27B/tree/0d85262fb80f4682770b68843f38d89717565345) calls for an 80 GB GPU.

The native Tencent WeMM-Decision 4B HTTP schema is unverified. If you already run it behind a compatible System One server, use the `compatible` preset for text; it does not advertise a WeMM-specific image protocol.

#### Clef Flash Ollama profile

Pull the [official Clef Flash Q8_0 package](https://ollama.com/library/clef-flash:9b-q8_0), then use the included [Modelfile](../examples/ollama/clef-flash.Modelfile) to create the local tag. It reuses the weights and image projector with a 4,096-token context and a batch size of 2,048.

```sh
ollama pull clef-flash:9b-q8_0
ollama create clef-flash-local:9b-q8_0 -f examples/ollama/clef-flash.Modelfile
```

In the Ollama component, set **Model preset** to `clef-flash-local:9b-q8_0`. This profile passed text and image probes on Windows Ollama 0.40.21 with a 10 GB RTX 3080.

## Choose OpenRouter for one call

Enable **OpenRouter** under **Components**, save the key in **Connection settings**, then select a model under **Operations → Decision**. Standalone hosts can load `dsh-system1/providers/openrouter` and explicitly pass a model to `decide()`. The default credential reference is `OPENROUTER_API_KEY`; set `apiKeyEnv` to use another. Use a dedicated key from a workspace with no configured or shared upstream provider credentials (BYOK).

The live-tested free routes are `perplexity/pplx-decider-v1.3:free`, [`antdigital/lingdt-decision-fast-1.0:free`](https://openrouter.ai/antdigital/lingdt-decision-fast-1.0%3Afree), and [`perplexity/pplx-decider-flash-v1.3:free`](https://openrouter.ai/perplexity/pplx-decider-flash-v1.3:free). All accept text and JSON (serialized as text), with `noul`, `choice`, and `score`.

To send one PNG, JPEG, or WebP, choose **Perplexity Decider Flash v1.3** or explicitly select **Perplexity Decider v1.3 (text and image)**. For a plugin call or headless Decision configuration, the latter model reference is `{ provider: 'openrouter', model: 'perplexity/pplx-decider-v1.3:free-image' }`. This local preset still sends the original `perplexity/pplx-decider-v1.3:free` model to OpenRouter. Existing references to that original ID remain text-only. The two standard presets use the same upstream build; for an independent fallback, choose another model instead of pairing them, since both can send the same text request.

Requests pin the upstream supplier and require the expected build, reported zero cost, and `is_byok:false`. Cost and BYOK are checked after the call and cannot prevent or reverse an upstream charge. Check each `answers[id].status` for refusals and missing distributions. Specifying a model skips DSH's fallback chain.
