# Testing and live model validation

[简体中文](testing.md) | [English](testing.en.md)

Checks come in three layers. The first two need no credentials or model services and run in `pnpm verify` and CI. The third calls real models explicitly.

| Layer | Command | Coverage |
| --- | --- | --- |
| Plugin tests | `pnpm test plugin` | Service contract, input and result validation, request/provider timeout precedence, cancellation, provider registration and unload. Uses fake providers and no backend protocol |
| Provider tests | `pnpm test providers` | Adapter request shapes, response normalization, error sanitization, missing credentials, plugin mount/unmount, and model-catalog/capability/timeout/primitive round trips for every built-in provider. Uses local HTTP fixtures or an injected `fetch` |
| Live model probes | `pnpm probe <target>` | Calls a real model through the public service and the provider plugin entry |

`pnpm test` runs the first two layers; `pnpm test <provider>` runs a single provider, for example `pnpm test nace`, and accepts several names. The shared provider conformance suite is `tests/providers/conformance.test.ts` and can run alone with `pnpm test conformance`. Add each new provider's model catalog, capabilities, and response fixtures to that suite, then add its protocol tests in `tests/providers/<provider>.test.ts`.

## Live model probes

Probes load the built `lib/`, so run `pnpm build` first, then `pnpm probe <target>`. Credentials come from `.env.local` at the repository root. Git ignores that file, and probes never print credential values. The DSH plugin itself reads DSH credentials or the process environment, not `.env.local`.

| Target | Kind | Requires | Optional environment |
| --- | --- | --- | --- |
| `typesafe` | Hosted API | `TYPESAFE_API_KEY` | `TYPESAFE_MODEL`, default `jev-1.16.0` |
| `nace` | Hosted API | `NACE_API_KEY` | `NACE_MODEL`, defaults to `drex-max-v2` at the official endpoint; `NACE_BASE_URL` |
| `meragpt` | Hosted API | `MERAGPT_API_KEY` | `MERAGPT_MODEL`, default `decider-1`; `MERAGPT_BASE_URL` |
| `liquid` | Hosted API | `LIQUID_API_KEY` | `LIQUID_MODEL`, default `d1.2`; `LIQUID_BASE_URL` |
| `cloudflare` | Hosted API | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | `CLOUDFLARE_MODEL`, default `clef-flash` |
| `gemini` | Hosted API | `GEMINI_API_KEY` | `GEMINI_MODEL`, default `gemini-decision-2` |
| `openrouter-ant` | Hosted API | `OPENROUTER_FREE_PROBE_API_KEY` | — |
| `sensenova` | Local service | A running SenseNova HTTP server | `SENSENOVA_BASE_URL`, default `http://127.0.0.1:18777` |
| `laya` | Local service | Python; prepared automatically on first run | `LAYA_BASE_URL`, `LAYA_MODEL` (default `auto`), `LAYA_TIMEOUT_MS`, `LAYA_API_KEY` |
| `clef-local` | Local service | Python and Git LFS; prepared automatically on first run | `CLEF_LOCAL_PORT` (default `8765`), `CLEF_DEVICE` |

Every probe checks that:

- the `noul`, `choice`, and `score` questions are all `ok`, with probabilities in [0, 1] and distributions summing to 1;
- the service reports the provider and model that actually ran;
- a pre-cancelled call returns `cancelled`, an unknown model returns `unsupported` before network I/O, and, where enabled, a 1 ms budget returns `timeout`. `sensenova` and `clef-local` skip the short timeout request to avoid leaving local inference running; `gemini`, `nace`, `meragpt`, and `liquid` skip it to avoid an extra metered inference.

`laya` and `clef-local` also check `/health`. `laya` requires the executed model to be a checkpoint loaded by the service and reports its revision and device; `clef-local` requires the pinned weight revision and reports quantization details.

Exit codes: `0` verified, `1` the result failed the contract or the call failed, `2` configuration is missing. A single response proves the integration path, not model quality or a latency benchmark.

## Release criteria for new hosted models

List a model as supported only after testing its real endpoint with valid credentials, all three decision primitives, and every advertised input type. Fixture responses, successful settings saves, and an HTTP 200 are not substitutes. Record the executed model, input types, and test date.

On 2026-12-23 the following models passed yes/no, single-choice and score checks for each listed input on their official endpoints. Media fixtures used solid colors, synthetic speech, color transitions and a refund policy PDF.

| Executed model | Verified inputs | Additional observations |
| --- | --- | --- |
| `jev-1.16.0` | Text, 400×400 PNG/JPEG | Across two positions of a red rectangle, the maximum Box edge error was 2% of the image side. The endpoint rejected 160×160 images with HTTP 400; see [image limits](providers.en.md). |
| `drex-max-v2` | Text, PNG/JPEG/WebP | Identified red in all three formats. |
| `gemini-decision-2` | Text, PNG/JPEG/WebP, WAV/MP3, MP4/WebM, PDF | Identified the color transition and the 21-day refund window. |
| `d1.3` | Text, PNG/JPEG/WebP, WAV/MP3 | Identified the image color and the animal named in synthetic speech. |

Volcengine Ark, Microsoft Foundry, OpenAI Decisions, HeyGen, and Liquid d1.3-ultra **through OpenRouter** remain candidates.

## OpenRouter candidate discovery

Run `node scripts/probe/openrouter-catalog.mjs` for public decision-model metadata. Pass model IDs to see endpoint tags and prices. On 2026-12-23, Perplexity Decider Flash v1.3 passed `noul`, `choice`, and `score` with text and one PNG, JPEG, or WebP. All four calls returned Perplexity build `perplexity/pplx-decider-flash-v1.3-20261112` at zero billed cost with `is_byok: false`. Perplexity Decider v1.3 also passed the three primitives with text and each of those image formats, returning `perplexity/pplx-decider-v1.3-20261112` at zero billed cost without BYOK. Both builds distinguished blue from red and distinguished synthetic Chinese labels for “refund pending” and “refund received”. Flash and the local standard text-and-image preset are appended to the existing two choices.

The other free candidates stay outside the allowlist. LangChain Raven 1 returned HTTP 422 because it requires a conversation trajectory. Respan Span 01 Lite rejected Choice with HTTP 400; its route accepts Noul. NVIDIA Nemotron 3.5 Decision 8B returned HTTP 400 because its upstream function was degraded. A catalog listing alone does not qualify a route.

The catalog also lists metered Liquid d1.3, Drex Max v2, and Jev 1.16 routes. Evaluate them under separate billing authorization, never as automatic fallbacks to a free route. The existing OpenRouter component offers four presets backed by three pinned free routes. Public metadata does not change that configuration. See the [OpenRouter Decisions API](https://openrouter.ai/docs/guides/features/decisions#discovering-decisions-models).

## OpenRouter Ant Digital LingDT live probe

On 2026-12-10, one synthetic ticket run through OpenRouter was executed by Ant Digital as `antdigital/lingdt-decision-fast-1.0-20261126`. The yes/no refund check, billing choice, and charge-count score were correct. OpenRouter reported zero cost and `is_byok:false`. To repeat, configure `OPENROUTER_FREE_PROBE_API_KEY`, then run `pnpm build` and `pnpm probe openrouter-ant`. The probe pins the supplier and maximum price and skips the extra short-timeout request.

## Gemini live probe

On 2026-12-09, all nine Google Decisions API requests for `gemini-decision-1` returned `noul`, `choice`, and `score` with complete distributions. The text check routed a refund inquiry. Media-only requests identified red in PNG/JPEG/WebP images, “zebra” in WAV/MP3 speech, a green-to-blue transition in MP4/WebM, and a 21-day refund window in PDF. Google reported 6,419 input tokens and zero output tokens.

Set `GEMINI_API_KEY` in your local `.env.local` and confirm project quota can be used. Run `pnpm build` and `pnpm probe gemini` for one synthetic text request. Run `node scripts/probe/gemini-media.mjs <synthetic-fixture-directory> [png jpeg webp wav mp3 mp4 webm pdf]` for one request per selected format. Name the red images `red.png`, `red.jpg`, and `red.webp`; the recording of “The animal I saw was a zebra.” `zebra.wav` and `zebra.mp3`; the green-to-blue clips `transition.mp4` and `transition.webm`; and the PDF containing “The refund window is 21 days.” `refund.pdf`.

## Local decision model validation

On 2026-12-10, Ollama 0.40.21 on Windows ran the actual Tev1 0.8B and Laya 322M Multilingual BF16 weights. Both returned the expected `noul`, `choice`, and `score` with complete distributions on refund tickets (English for Tev1, Chinese for Laya). The first calls took about 102 and 119 seconds, including model load. The Ollama component defaults to a 180-second budget.

With the model pulled and Ollama running, run `pnpm build` and `node scripts/probe/local-decision.mjs tev1:0.8b http://127.0.0.1:11434`. For Laya's Chinese case, use `node scripts/probe/local-decision.mjs laya:322m-multilingual-bf16 http://127.0.0.1:11434 . text-zh`. The probe uses the plugin's decision service and checks all three results against known answers.

On the same Windows runtime, `d3:2b-q8_0` passed English text, PNG, JPEG, and WebP probes. Swapping a red PNG for a blue PNG with the questions and options unchanged dropped the probability of red from 99.91% to 0.11%. The first call took about 13 seconds including load on an RTX 3080. To repeat, run `node scripts/probe/local-decision.mjs d3:2b-q8_0 http://127.0.0.1:11434 <fixture-directory> text png png-blue jpeg webp`. Supply solid-color `red.png`, `blue.png`, `blue.jpg`, and `green.webp`.

`nimble:9b-q4_K_M` passed two English tickets through the same runtime, returning all three primitives and complete distributions over three choices and three score levels. Replacing a duplicate charge with an app crash and no charge took the refund probability from 99.84% to 1.50%, switched the queue from billing to support, and changed the likeliest charge level from “two or more” to “none.” The first call took roughly 25 seconds. The native probabilities passed validation directly.

The stock `clef-flash:9b-q8_0` started with a context and batch size of 16,384, then failed to allocate a roughly 17 GiB CUDA compute buffer on the 10 GB card. With the [Clef Flash Ollama profile](providers.en.md#clef-flash-ollama-profile), the same weights and projector passed all five text and PNG/JPEG/WebP requests. Swapping a red PNG for a blue PNG dropped the probability of red from 98.17% to 1.01%. Ollama reported 36% CPU / 64% GPU; the first call took about 10 seconds. Repeat the d3 probe above with the tag `clef-flash-local:9b-q8_0`.

Ollama rejected both `strands-decider:2b` and `pplx-decider-flash:4b` before download on Windows because the tags need MLX. They are not included as live-tested presets.

On the same day, llama.cpp b12977 ran the official GGUFs on WSL CPU. d1-2B (Q4_K_M with an F16 projector) passed text, PNG/JPEG/WebP, and MP4. d1-Omni-2B (Q8_0 with a Q8_0 projector) also passed WAV. WebP and MP4 needed both FFmpeg and FFprobe on the server PATH. This llama.cpp build returns the median score bucket for both models; the adapter checks the distribution and returns the expected level required by System1. For the d1-Omni text case, the raw bucket of `1` became `0.9677458`.

OmAI validation used only the 2B model: the original BF16 checkpoint and HTTP server ran on WSL CPU with PyTorch 2.10.0 and Transformers 5.17.0. Text, PNG/JPEG/WebP, and MP4 passed, with all three decisions correct across five synthetic requests. The model recognized the video's green-to-blue transition in about 62 seconds, so OmAI defaults to a 180-second timeout. This CPU setup uses PyTorch reference kernels without the GPU-only flash-linear-attention and causal-conv1d packages.

A larger local model in the same family can qualify through the same HTTP contract as a live-tested smaller model. OmAI 27B uses the identical HTTP handler and input contract as 2B; only the default model name and batch size change in the server launcher. It is labeled “Protocol compatible.” The 27B weights were not loaded for this check. A fixture verifies that the 27B preset rejects a response identifying the 2B model.

For media, run `node scripts/probe/local-decision.mjs <preset> <loopback service URL> <synthetic fixture directory> text png jpeg webp mp4`; add `wav` for `d1-omni-2b-gguf`. Supply a red `red.png`, blue `blue.jpg`, green `green.webp`, green-to-blue `transition.mp4`, and `zebra.wav` saying “The animal I saw was a zebra.”

Run local Clef-Omni on a WSL CPU with llama.cpp b12977:

```sh
llama-server -m clef-omni-Pollard-IQ2_XXS.gguf --mmproj mmproj-clef-omni-BF16.gguf -ngl 0 -t 6 -c 2048 -b 2048 -ub 2048 -np 1 --no-warmup
```

For `clef-omni-gguf`, pass `text png jpeg webp wav mp4 png-blue wav-elephant mp4-reverse`. The last three keep the questions and option order fixed: supply a blue `blue.png`, change “zebra” to “elephant” in `elephant.wav`, and reverse the video in `reverse.mp4`. All three decisions were correct in each of the nine requests. Reversing the video lowered the choice probability for green → blue from 98.6% to 2.6%.

## SenseNova local probe

Follow the [SenseNova provider setup](providers.en.md#sensenova-decision-4b) and wait for the local server to report readiness. The upstream server exposes `/health` at `http://127.0.0.1:18777/health` by default. Leave it running and, from this repository in another terminal, run:

```sh
pnpm build
pnpm probe sensenova
```

With an upstream checkout, run `node scripts/probe/sensenova-media.mjs <upstream>/examples/assets`. The check requires both damage and refund labels for a Chinese support ticket, verifies the position and bounding box of the red parcel in `parcels.jpg`, then checks the color sequence and the red parcel’s interval in `conveyor.mp4` (about 2–6 seconds).

Verified on 2026-12-24 with Windows, RTX 3080, upstream `757d60d` and Q4_K_M. The HTTP worker loaded the separate F16 projector, and FFmpeg 9 used `-fps_mode passthrough` in place of the removed `-vsync 0`. All three text checks, multi-select and both image box checks passed. The video sequence was blue, red, yellow; a separate Locate call returned 1.73–5.32 seconds.

The probe checks `noul`, `choice`, and `score` on a synthetic text request through the DSH adapter and verifies the reported model ID. If the service uses a different loopback origin, set `SENSENOVA_BASE_URL` in `.env.local` or your environment. For a separate video check, run the [Locate example](locate.en.md#locate-an-event-in-one-video) on a short MP4 with a known event and compare the returned interval with playback. `pnpm test sensenova locate` exercises media and multi-select protocol fixtures without a model server.

## Hindsight local probe

In a Python 3.12 environment on Linux or WSL, start the Transformers server shipped with [Hindsight 1127](https://huggingface.co/hindsight-ai/hs-decide-1-flash/tree/1127). This CPU setup caps each request at 4,096 tokens:

```sh
python3.12 -m venv .venv-hindsight
. .venv-hindsight/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu 'torch==2.10.0'
pip install 'huggingface-hub>=1.0'
hf download hindsight-ai/hs-decide-1-flash --revision 1127 --local-dir hs-decide-1-flash
pip install './hs-decide-1-flash/serving[server]' 'transformers==5.17.0'
OMP_NUM_THREADS=6 hindsight-decision serve ./hs-decide-1-flash --engine transformers --device cpu --host 127.0.0.1 --port 18897 --max-request-tokens 4096
```

In another terminal, run the English and Chinese refund-ticket probes from this repository:

```sh
pnpm build
node scripts/probe/local-decision.mjs hs-decide-1-flash http://127.0.0.1:18897 . text text-zh
```

On 2026-12-10, the WSL CPU run correctly identified the refund request, picked billing, and scored the number of charges for both tickets, with complete choice and score distributions. This Transformers server accepts text or JSON state. Once it is running, enable **Hindsight Decision** in DSH and select `hs-decide-1-flash` under **Operations → Decision**. The component is disabled by default.

## LemonDecider local probe

Start the native HTTP server from [inclusionAI's LemonDecider 4B v3.2 release](https://huggingface.co/inclusionAI/LemonDecider/tree/4193a122beb01e1ecaf796daf288d5f4b949bae9). In WSL or Linux, with Python 3.12:

```sh
python3.12 -m venv .venv-lemon
. .venv-lemon/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu 'torch==2.10.0' 'torchvision==0.25.0'
pip install 'huggingface-hub==1.24.0'
hf download inclusionAI/LemonDecider --revision 4193a122beb01e1ecaf796daf288d5f4b949bae9 --local-dir lemondecider-v3.2
pip install -r lemondecider-v3.2/requirements.txt
OMP_NUM_THREADS=4 MKL_NUM_THREADS=4 python lemondecider-v3.2/model.py --serve --device cpu --host 127.0.0.1 --port 18174 --image-max-pixels 65536
```

Enable **Self-hosted System One** and select `LemonDecider-4B-v3.2`. The preset uses `http://127.0.0.1:18174` by default and checks the server's actual model ID. It accepts one image; the model weights alone are 9.08 GB, so leave memory for PyTorch and run one large CPU model at a time on a memory-constrained host.

On 2026-12-10, the original BF16 weights with PyTorch 2.10.0 and Transformers 5.17.0 returned complete distributions for all three primitives on Chinese JSON and paired red/blue PNG inputs. Requests took about 14 s on text and 19–21 s on single images. Blue JPEG and green WebP also passed through the DSH preset. The isolated image-test process peaked at 8.37 GiB under a 9.5 GiB memory cap.

After `pnpm build`, run `node scripts/probe/local-decision.mjs LemonDecider-4B-v3.2 http://127.0.0.1:18174 <fixture-directory> text-zh png png-blue jpeg webp`. Use solid-color `red.png`, `blue.png`, `blue.jpg`, and `green.webp`.

## Nace credentials and live probe

The DSH provider stores its API key in DSH credentials under `NACE_API_KEY`; the live probe instead reads `NACE_API_KEY` from the repository-root `.env.local`. Add the key there without committing the file. The probe defaults to `drex-max-v2` at the official endpoint, or to `drex-v2.0` when `NACE_BASE_URL` points to a compatible deployment. Set `NACE_MODEL` to select a different model supported by that deployment.

Check a key and the models enabled for it before spending credit on inference. Nace's read-only `GET /v1/models` works even when the account has no credit and does not count toward its rate limit ([authentication](https://console.nace.ai/docs/drex/guides/authentication), [limits](https://console.nace.ai/docs/drex/reference/limits)):

```sh
curl --fail-with-body https://console.nace.ai/v1/models \
  -H "Authorization: Bearer $NACE_API_KEY"
```

After `pnpm build`, `pnpm probe nace` sends one real `POST /v1/systemone` with three questions and may spend account credit. Run it when that usage is acceptable. Probe output never includes the key. A successful response confirms the integration path for that key and model, not decision quality or latency.

Set `NACE_MODEL` to `drex-max-finance` to test the legacy Finance ID; on hosted Nace the executed model should be Max v2. This probe covers text only; validate images separately through the `decide()` request’s `images` field.

## meraGPT credentials and live probe

Set `MERAGPT_API_KEY` in the repository-root `.env.local`; `MERAGPT_MODEL` selects a model (default `decider-1`), and `MERAGPT_BASE_URL` can override the API root. `pnpm probe meragpt` sends one real inference request covering all three primitives. It skips the short-timeout inference to avoid spending prepaid credit on a second request. Check the account balance before running it; insufficient credit returns HTTP 402. The probe never prints the key.

## Liquid AI live probe

Set `LIQUID_API_KEY` in the repository-root `.env.local`. Run `pnpm build`, then `pnpm probe liquid` for the default `d1.2`, or set `LIQUID_MODEL` to `d1.3`, `d1.3-ultra`, or `d1.2-ultra`. The probe sends one synthetic text request with all three decision primitives and may use account credit.

On 2026-12-10, three requests to Liquid's direct endpoint returned `d1.3-ultra` and all 10 expected answers. The inputs were text only, PNG + WAV, and JPEG + WebP + MP3. Distinct colors verified that JPEG and WebP were both read. Liquid reported 536 input tokens and zero output tokens. Those requests covered Decision. The separate Locate catalog lists `d1.2`, `d1.2-ultra`, `d1.3` and `d1.3-ultra`; use the Locate probe below to exercise that path.

On 2026-12-23, `d1.3` and `d1.3-ultra` also passed live Locate checks: both found the invoice number after an emoji prefix with exact source offsets and located the red rectangle in a PNG.

On 2026-12-23, all four direct Liquid routes passed multi-select and [typed extraction](extract.en.md). Each selected both billing and delivery and read the Chinese issuer, 1234.50 CNY, and 2026-04-03 from a synthetic invoice with a supplementary-plane character before the fields. The evidence spans matched the original text by Unicode code point, and a missing email field returned null.

In a live multimodal check, each model received one synthetic ticket marked high priority, a solid red PNG, and a 2.8-second synthesized WAV saying “The animal I saw was a zebra.” Separate questions checked text scoring, image classification, and a yes/no judgment on the recording.

| Model returned | High-priority score (out of 2) | Probability of red | Probability the recording says “zebra” | Elapsed |
| --- | ---: | ---: | ---: | ---: |
| `d1.2` | 1.9888 | 99.90% | 96.52% | 1.04 s |
| `d1.2-ultra` | 1.9996 | 99.91% | 97.61% | 4.78 s |

Both models assigned less than 1.2% probability to the negative control, “Does the recording say elephant?” Each successful request used 236 input tokens and 0 output tokens; the API reported a combined cost of about $0.000015. Ultra initially returned HTTP 429 and succeeded on a separate retry after a pause.

## Host Loader probe

Install a DSH release listed in `dsh.compatibility.dshReleases` in a separate directory, then run:

```sh
pnpm build
pnpm probe:host <absolute-path-to-test-host/node_modules/@deepseek-ai/dsh/package.json>
```

The probe loads `cordis.patch.yml` through the real Loader and checks built-in provider registration, English and Chinese component titles and descriptions, settings changes, pre-cancellation, and unload. In the host's tool registry it checks `system1_decide` activation and fallback results, toggles `system1_locate` independently through settings, and confirms that an image-only route skips text requests. By default it calls no external models.

The probe also enables `system1_extract` through the real settings service and runs a typed number extraction against its local HTTP fixture. Run `pnpm test extract liquid` for offline extraction and multi-select coverage.

For DSH `0.2.3-alpha.4`, `0.3.0-alpha.1`, `0.3.0-rc.1`, or `0.3.0-rc.4`, use Node.js 24.22.3 or later in the 24.x series, or 26.13.1 or later in the 26.x series. When installing the test host inside the repository, use pnpm's `--ignore-workspace`:

```powershell
New-Item -ItemType Directory -Force .scratch/local-providers/host | Out-Null
if (-not (Test-Path .scratch/local-providers/host/package.json)) {
  '{"name":"dsh-system1-host-probe","private":true,"version":"0.0.0"}' |
    Set-Content -Encoding utf8 .scratch/local-providers/host/package.json
}
pnpm --dir .scratch/local-providers/host add --ignore-workspace --save-exact @deepseek-ai/dsh@0.3.0-rc.4
```

To test an installed System One package, append `--bundle=<path to installed dsh-system1/package.json>` to the probe command. Use matching Cordis, credentials, and Typert versions in the host and plugin.

pnpm may report `ERR_PNPM_IGNORED_BUILDS`. The Loader probe does not depend on the skipped native build scripts; confirm the packages are installed and run the probe separately.

## Cloudflare credentials

The live probe sends a real inference request to Cloudflare. Before running it, confirm that the account's permissions, allocation, and billing settings are appropriate for the validation.

1. Open the [Workers AI dashboard](https://dash.cloudflare.com/?to=/:account/ai/workers-ai) and choose **Use REST API**.
2. Choose **Create a Workers AI API Token**, keep the prefilled permissions (`Workers AI - Read`, `Workers AI - Edit`), then create and copy the token.
3. Copy the Account ID from the same page.
4. Add both to `.env.local`:

   ```
   CLOUDFLARE_ACCOUNT_ID=<Account ID>
   CLOUDFLARE_API_TOKEN=<token>
   ```

5. Run `pnpm build`, then `pnpm probe cloudflare`. Set `CLOUDFLARE_MODEL=clef` to check the full model.

Select each hosted model with `CLOUDFLARE_MODEL`: `clef`, `clef-flash`, or `clef-omni`. This probe checks text inference; video requires a separate `videos` request to `clef-omni`. Use clips with reversed content order and check that answers change accordingly; an HTTP success alone does not establish that the model read the video.

## Local services

`pnpm probe laya` and `pnpm probe clef-local` prepare what they need on demand, and only for the target being probed:

1. If a service already answers `/health` at the endpoint, the probe uses it, waits for the model to load, and leaves it running afterwards.
2. Otherwise (only for `127.0.0.1`/`localhost`), the probe creates the virtual environment with pinned dependencies if missing, downloads the model if missing, starts the service in the background with logs in `serve.log`, probes it once ready, and stops it afterwards.

Everything lives in the Git-ignored `.scratch/local-providers/<laya|cloudflare>/`, tools keep their default cache locations, and services bind only to `127.0.0.1`. Set `PYTHON` to choose the interpreter used to create virtual environments.

### Laya

The [official service](https://github.com/NandhaKishorM/laya) implements `/v1/systemone` directly. Pinned dependencies are `laya[serve]==0.5.13` and `torch==2.14.1+cpu`, verified with a local probe on Python 3.13. The service runs on CPU (override with `LAYA_DEVICE`) and preloads `multilingual`; the official service downloads its checkpoint on first start. The probe uses a Chinese sample, so `auto` routes to that checkpoint; other models may load lazily.

The top-level `model` in a Laya response is the service name `laya-rl-agent`; the plugin prefers `routing.model` as the executed model.

### Clef

The [official Clef-flash release](https://huggingface.co/Cloudflare/clef-flash) ships weights and a Python decision function, but no HTTP service. `tests/providers/clef-local/serve.py` is a thin wrapper that mirrors the Workers AI REST route. The backbone uses NF4 double quantization with BF16 compute, and the joint schema head stays in BF16. Local results are not equivalent to the cloud deployment's precision or implementation; validate the cloud with `pnpm probe cloudflare`.

The same `cloudflare` provider can target the local wrapper: set `baseURL` to `http://127.0.0.1:8765/client/v4` and use any placeholder Account ID and token. To use cloud and local together, mount it twice with different `id` values.

- Dependencies: `tests/providers/clef-local/requirements.txt` (CUDA 12.8 wheels, Windows/Python 3.13).
- Model: pinned revision `17f0b0ad64efb65d273590632833508766b2aae6`, about 19 GB of raw weights. The first probe downloads it with Git LFS into `.scratch/local-providers/cloudflare/model`, with resumable transfers; Git LFS must be installed. Afterwards the weights exist both in the working tree and in `.git/lfs`, about 40 GB in total. Once `lfs fsck` passes, deleting `model/.git/lfs/objects` frees about half of that, but `lfs fsck` can no longer verify the weights.
- Device: `cpu` by default; `CLEF_DEVICE=cuda:0` uses the GPU and needs enough VRAM.

The service itself never downloads weights: `--model-path` (or `CLEF_MODEL_PATH`) is required, and startup checks the pinned commit and that code and configuration files are clean. To run it manually:

```powershell
& .scratch/local-providers/cloudflare/venv/Scripts/python.exe -I tests/providers/clef-local/serve.py --model-path .scratch/local-providers/cloudflare/model --device cpu --port 8765
```

On CPU, loading takes about a minute and one inference about a minute; the probe waits up to 300 seconds. The wrapper caps input at 4096 tokens and does not emulate cloud quotas, authentication, or concurrency.

## TypeSafe

The [official documentation](https://docs.typesafe.ai/introduction/quickstart) offers a hosted API only, with no deployable local Jev release. Set `TYPESAFE_API_KEY` in `.env.local` and run `pnpm probe typesafe`.

## Locate validation

Run `pnpm test locate` to replay the Nace and Liquid text and image fixtures without credentials. The suite checks repeated text after non-BMP characters, pixel coordinates for two boxes, empty versus missing result arrays, cancellation, fallback, and Agent tool withdrawal. It also exercises video routing, zero-based fractional timestamps, invalid intervals, and the video Agent call. See the [SenseNova local probe](#sensenova-local-probe) for a separate check against a running video backend.

Before sending hosted probes, confirm that the source can be sent to the provider and that the account has approved credit or quota. Nace's free model-list request checks credentials, but does not run either Locate endpoint. For a small live check, enable Locate, select the intended model explicitly and run the [Locate plugin example](../examples/locate.ts) with synthetic text or one raster image.
