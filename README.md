<div align="center">

# dsh-system1

**The ultimate System1 plugin for DeepSeek Harness.** Use `ctx.system1.decide()` to classify, filter, or score, [Locate](docs/locate.en.md) to find text passages, image regions, or video time ranges, and [Extract](docs/extract.en.md) to read named values from source text. Each operation also has an Agent tool.

[![CI](https://github.com/exoticknight/dsh-system1/actions/workflows/check.yml/badge.svg)](https://github.com/exoticknight/dsh-system1/actions/workflows/check.yml) [![npm version](https://img.shields.io/npm/v/dsh-system1)](https://www.npmjs.com/package/dsh-system1) [![License](https://img.shields.io/github/license/exoticknight/dsh-system1)](LICENSE) [![Maintained with RED](https://img.shields.io/badge/maintained_with-RED-C1121F)](https://github.com/exoticknight/red)

[![dsh.pub registry status](https://dsh.pub/api/badges/exoticknight/dsh-system1.svg)](https://dsh.pub/en/plugins/?q=exoticknight%2Fdsh-system1) [![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/exoticknight/dsh-system1)
[![dsh-xray](https://img.shields.io/endpoint?url=https%3A%2F%2Funstone.github.io%2Fdsh-xray%2Fbadge%2Fexoticknight__dsh-system1.json)](https://unstone.github.io/dsh-xray/p/exoticknight__dsh-system1.html) [![DSH Market](https://raw.githubusercontent.com/2BingLing/dsh-market/master/assets/readme/badge-listed-en.svg)](https://dsh.market/) [![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

English | [简体中文](README.zh-CN.md)

</div>

## Providers and models

Choose a provider component to route the request, then a model to answer it. For example, Cloudflare developed Clef-Omni: select the Cloudflare component for Workers AI, or the llama.cpp component to run the GGUF weights locally.

| DSH provider component | Model options | Deployment and notable support |
| --- | --- | --- |
| TypeSafe (`typesafe`) | `jev-latest`, `jev-preview`, `jev-1.16.0`, `jev-1.14.0`, `jev-1.13.0` | Hosted Jev; PNG/JPEG; `box` requires `jev-1.16.0`, `jev-1.14.0` or `jev-preview`; optional 262k context. |
| Cloudflare (`cloudflare`) | `clef`, `clef-flash`, `clef-omni` | Workers AI or a compatible local Clef service; PNG/JPEG/WebP; `clef-omni` also accepts audio and video. |
| Nace.AI (`nace`) | `drex-max-v2` | Hosted Drex; accepts images and up to 262,144 tokens per request. |
| meraGPT (`meragpt`) | `decider-1`, `decider-1.1` | Hosted Decider 1.1; accepts PNG/JPEG/WebP and up to 32,768 tokens for state plus any one question. |
| Liquid AI (`liquid`) | `d1.2`, `d1.2-ultra`, `d1.3`, `d1.3-ultra` | Hosted decisions, including multi-select, on text, images and WAV/MP3 audio, plus field extraction from text. |
| Laya (`laya`) | `auto`, `english`, `multilingual`, `typed-decisions` | Self-hosted [Laya server](https://github.com/NandhaKishorM/laya); text only; API key optional. |
| [SenseNova](docs/providers.en.md#sensenova-decision-4b) (`sensenova`) | `SenseNova-Decision` | Opt-in local component; text, JPEG/PNG and MP4 for Decision; image boxes and video time ranges for Locate. |
| [Chinese Decision](docs/providers.en.md#chinese-decision) (`chinese-decision`) | `chinese-decision` | Opt-in desktop component; uses your server’s checkpoint for text decisions; no API key. |
| [Gemini](docs/providers.en.md#google-gemini) (`gemini`) | `gemini-decision-2`, `gemini-decision-1` | Opt-in hosted API for text, images, audio, video, and PDF. |
| [OpenRouter](docs/providers.en.md#choose-openrouter-for-one-call) (`openrouter`) | Perplexity Decider v1.3, Ant Digital LingDT Decision Fast 1.0, Perplexity Decider Flash v1.3 | Opt-in pinned free routes; choose Flash or the standard text-and-image preset for one PNG, JPEG, or WebP. |
| Ollama (`ollama`) | `tev1:0.8b`, `laya:322m-multilingual-bf16`, `nimble:9b-q4_K_M`, `d3:2b-q8_0`, `clef-flash-local:9b-q8_0` | All five take text. d3 and Clef Flash also take PNG/JPEG/WebP. Clef Flash uses the tested low-memory settings. |
| llama.cpp (`llama-cpp`) | `d1-2b-gguf`, `d1-omni-2b-gguf`, `clef-omni-gguf` | Local runtime; all three take images and MP4. Both Omni models also take WAV. |
| OmAI (`omai`) | `vlx-decide-1.0-2b`, `vlx-decide-1.0-27b` | Self-hosted; text, images, MP4. The 2B checkpoint was tested; 27B is protocol compatible. |
| Hindsight (`hindsight`) | `hs-decide-1-flash` | Self-hosted; text and JSON inputs verified on the Transformers CPU server. |
| Self-hosted System One (`local-systemone`) | `LemonDecider-4B-v3.2` (inclusionAI); enter your server’s model ID for a custom connection | LemonDecider takes text/JSON and one image; `compatible` is the generic text connection preset. |
| Custom | — | Any backend implementing the public provider contract. |

See [provider setup](docs/providers.en.md) for credentials, endpoints, and limits. See [model-specific Liquid live results](docs/testing.en.md#liquid-ai-live-probe).

[System One models](https://systemonemodels.org/guides/what-is-a-system-one-model/) are decision models that return typed answers with probabilities instead of generated text. The name borrows Kahneman's "fast thinking": they handle narrow judgments such as gating, routing, and scoring, while the main LLM writes and reasons.

| Primitive | Result                                                               |
| --------- | -------------------------------------------------------------------- |
| `noul`    | Yes/no: probability that the proposition is true (`probabilityTrue`) |
| `choice`  | Candidate key and the full probability distribution                  |
| `multi_choice` | Zero or more keys and independent probabilities per option |
| `score`   | Expected zero-based level and the probability distribution           |
| `box`     | Normalized image coordinates for a located object (model-dependent)  |

Requests and responses are validated, and each question gets its own result. Calls support cancellation, per-attempt timeouts, and fallback models, and return execution metadata.

## Install from npm

Install the package in a project that uses System One:

```sh
npm install dsh-system1
```

To activate the bundled service and providers in dsh, add the npm package to the profile you run. Replace `<profile>` with your profile name:

```sh
dsh plugin --profile <profile> add dsh-system1
```

The dsh plugin command requires a profile; installing into one profile does not activate the bundle in other profiles. To use the GitHub repository as the package source, replace `dsh-system1` in that command with `github:exoticknight/dsh-system1`.

The bundled patch mounts the service and built-in providers. In **System One** settings, open **Decision**, **Locate**, or **Extract** to enable the operation and choose its primary model and ordered fallbacks. Open the provider component from DSH's **Components** list to see that instance's models and edit its endpoint, credentials, or timeout. Saving a disabled operation keeps its settings for next time.

Decision defaults to TypeSafe `jev-latest`; Locate and Extract start off until configured. Each attempt uses the request's `timeoutMs` when supplied, then the provider's configured timeout or its own default: 800 ms for TypeSafe, Laya, and Cloudflare; 10,000 ms for meraGPT, Liquid AI, and Chinese Decision; 60,000 ms for Nace; 120,000 ms for SenseNova. Each fallback gets the full budget, so total request time can grow with the chain length. For connection and credential details, see [provider setup](docs/providers.en.md).


The Web settings page and agent tools have been verified on DSH `0.2.2-rc.5`, `0.2.3-alpha.4`, and `0.3.0-rc.1`. The Loader, settings service, and tool registry also passed on `0.3.0-rc.4`. On that version, the Web settings retained Liquid AI / d1.3 as the Extract model and kept the Extract tool enabled after a reload. To run a DSH 0.3 prerelease from npm, use Node.js 24.22.3 or later in the 24.x series, or 26.13.1 or later in the 26.x series. See [DSH runtime requirements](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.1/docs/upgrade-guide/v0.2.3-alpha.1/node-24-22-3/guide.md).

Under Operations → Decision, combine filters such as Free route and Image before choosing a default or fallback model. After saving provider settings, the workspace owner can select a model and confirm a connection test using synthetic data. Hosted providers may charge for the request.

## Update notices

The first load of a new plugin release in DSH Web automatically shows an update summary. Select **Release notes** in the System One plugin settings to read it again. The summary ships with the plugin and works offline; the full release notes link requires a connection.

The current browser stores only the last shown notice ID for the current DSH origin. Refreshing or restarting does not repeat the notice; clearing site data, switching browsers, or downgrading and upgrading again may show it again. If browser storage or cross-tab coordination is unavailable, automatic notices are skipped and manual viewing remains available.

## Agent tool

Once installed, the agent can call the `system1_decide` tool without a consumer plugin. The main model can hand yes/no checks, classification, and scoring to System One and decide the next step from the returned probabilities. The tool uses the default service and model configured above.

The bundled `system1-tool` component is on by default and exposes `system1_decide` while Decision is enabled. To add `system1_locate` or `system1_extract`, enable [Locate](docs/locate.en.md) or [Extract](docs/extract.en.md), choose a primary model, and turn on its **Agent tool** switch. Disable the shared component on the Plugins page, or set `disabled: true` on its entry in a headless profile, to remove Agent tools without turning off plugin calls. See the [Decision tool API](docs/api.en.md#agent-tool).

## Use from a consumer plugin

In your consumer plugin project, install the package with the npm command above. Then declare `inject: ['system1']` and import this package's Cordis type augmentation:

```ts
import type { Context } from '@deepseek-ai/cordis'
import type {} from 'dsh-system1'

export const inject = ['system1']

export async function apply(ctx: Context) {
  const result = await ctx.system1.decide({
    state: 'The user asked about a refund.',
    questions: {
      refund: {
        type: 'noul',
        instructions: 'Is the user asking about a refund?',
      },
      topic: {
        type: 'choice',
        instructions: 'Choose a topic.',
        criteria: { billing: 'Billing', technical: 'Technical support' },
      },
      urgency: {
        type: 'score',
        instructions: 'Rate urgency.',
        criteria: ['Normal', 'Urgent', 'Critical'],
      },
    },
  })

  if (result.answers.topic.status === 'ok') {
    return result.answers.topic.answer.value // 'billing' | 'technical'
  }
  return result.answers.topic.error
}
```

`noul` returns `probabilityTrue`; `choice` returns a candidate key and its full distribution; `score` returns an expected level and probabilities ordered by `criteria`; `box` returns normalized image edges. These are model outputs, so consumer plugins choose their own decision thresholds and actions. Runtime failures are reported per question with `status: 'error'`; malformed call structures throw `System1InputError`.

See [API and provider development](docs/api.en.md) for the full contract and [the consumer example](examples/consumer.ts). TypeSafe supports `jev-latest`, `jev-preview`, `jev-1.16.0`, `jev-1.14.0`, and `jev-1.13.0`; see [provider setup](docs/providers.en.md) for other services and their limits.

## Development

Use the Node.js and pnpm versions declared in `package.json`:

```sh
pnpm install --frozen-lockfile
pnpm verify
```

`pnpm test` runs the plugin and provider tests with local fixtures, as CI does; `pnpm test <plugin|providers|provider name>` runs a subset. Hosted probes use credentials from `.env.local` and can consume quota or prepaid credit. `pnpm probe laya` and `pnpm probe clef-local` prepare a local service on first use; [`pnpm probe sensenova`](docs/testing.en.md#sensenova-local-probe) connects to a server you start separately. See [testing and live model validation](docs/testing.en.md) for all targets.

See the [contribution guide](CONTRIBUTING.md) and [release process](docs/releasing.en.md).

## License

Licensed under the [Apache License 2.0](LICENSE).
