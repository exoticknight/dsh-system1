# 模型服务配置

[简体中文](providers.md) | [English](providers.en.md)

在 **System One** 设置的**操作**区，选择某项操作的标签页来设置主模型和备用顺序。从 DSH 的**组件**列表打开对应服务商子插件，在**连接设置**中修改端点、密钥和可选的 `timeoutMs`，或在**模型与能力**中查看该实例支持的输入及已使用它的路由。使用同一实例的操作共享连接设置。

模型按已保存的路由显示「定位 · 主模型」「定位 · 备用 2」等位置；备用序号按整条路由计算，不因更换服务商而重新编号。没有加入任何已保存路由的模型显示「未被选用」。这些专用页面对应随包提供的组件行；修改行内的实例 `id` 仍可用原入口，另行添加的组件行由其插件自行提供设置页。

操作启用后，调用方可通过 `model: { provider, model }` 临时选模。每个模型都获得完整超时预算，包括能力检查和 HTTP 调用。超时依次取调用指定的 `timeoutMs`、所选 provider 的超时设置及其默认值。留空即用默认值。本地模型首次加载和 CPU 推理需要更长的预算时，可调高超时。详见[备用模型](api.md#备用模型)。

| Provider | 模型 | 默认超时 | 默认服务地址 | 凭据引用 |
| --- | --- | ---: | --- | --- |
| `typesafe` | `jev-latest`、`jev-preview`、`jev-1.14.0`、`jev-1.13.0` | 800 ms | `https://api.typesafe.ai` | `TYPESAFE_API_KEY` |
| `laya` | `auto`、`english`、`multilingual`、`typed-decisions` | 800 ms | `http://127.0.0.1:8000` | `LAYA_API_KEY`，可选 |
| `chinese-decision` | `chinese-decision`（桌面，可选启用） | 10,000 ms | `http://127.0.0.1:8787` | 无 |
| `meragpt` | `decider-1`、`decider-1.1` | 10,000 ms | `https://meragpt.com` | `MERAGPT_API_KEY` |
| `liquid` | `d1.2`、`d1.2-ultra` | 10,000 ms | `https://api.liquid.ai/decisions` | `LIQUID_API_KEY` |
| `nace` | `drex-max-v1.2`、`drex-max-finance`（托管） | 60,000 ms | `https://console.nace.ai` | `NACE_API_KEY` |
| `cloudflare` | `clef`、`clef-flash`、`clef-omni` | 800 ms | `https://api.cloudflare.com/client/v4` | `CLOUDFLARE_API_TOKEN` |

`jev-1.14.0` 和 `jev-1.13.0` 是固定版本。`jev-latest` 指向最新稳定版，`jev-preview` 指向最新发布版；别名映射会随 TypeSafe 更新。需要固定行为时选择版本 ID。详见 TypeSafe 的[模型目录](https://docs.typesafe.ai/models)。

provider 模型目录与能力由本项目显式维护，不会在运行时自动覆盖。跟进上游更新时，先核对官方 changelog、模型页或 schema 的模型 ID、输入格式与限制，再更新对应 provider 的模型目录、能力声明、传输 fixture 和中英文文档；动态别名只跟随模型名称，不代表新能力已同步。价格等上游可变信息不纳入产品契约。

密钥优先通过 DSH credentials 服务解析；宿主没有该服务时读取进程环境。密钥不会回显。在服务组件的设置页填写 API Key 后，与连接参数一起点「保存设置」写入 DSH 凭据存储；留空保存会保留已有密钥。设置页仅在当前值与包默认值不同时显示「已覆盖」，「恢复默认值」会写回包默认值。各独立 provider 插件可用 `id` 和 `apiKeyEnv` 自定义注册名及凭据引用。

## 本地部署范围

启动、复测与验证边界见[测试与真实模型验证](testing.md)。

Laya 提供[官方本地 HTTP 服务](https://github.com/NandhaKishorM/laya)，可直接接入本插件的 `/v1/systemone` 传输。Laya 0.5.13 已通过 CPU 上的中文多语言探针。Cloudflare 发布了 [Clef-flash 权重和决策推理代码](https://huggingface.co/Cloudflare/clef-flash)；本地运行需要同时加载 backbone 和 joint schema head，普通聊天模型服务不能替代该决策接口。仓库提供的本地包装复刻 Workers AI REST 路径，同一个 `cloudflare` provider 将 `baseURL` 指向本地即可使用；本地 Clef 推理与 Cloudflare Workers AI 云端接口需要分别验证。

TypeSafe 的[公开部署说明](https://docs.typesafe.ai/introduction/quickstart)目前提供托管 API；[模型文档](https://docs.typesafe.ai/models)未提供可据此部署的 Jev 本地发行版。本项目通过真实托管调用验证 TypeSafe，不将本地协议模拟计作 Jev 本地推理。

### Chinese Decision

按[上游部署说明](https://github.com/yanqiangmiffy/chinese-decision#readme)启动提供 `POST /v1/systemone` 的服务。在 DSH Tauri 的 **插件 → System One → 包含的组件** 中启用 **Chinese Decision**，保存服务根地址（默认 `http://127.0.0.1:8787`）。然后在 **操作 → 决策** 选择 **Chinese Decision** 作为主模型或备用。桌面只提供一个 `chinese-decision` 模型，服务端部署哪个检查点就用哪个；换权重后不用改路由。

独立 Cordis 宿主可以显式挂载 `dsh-system1/providers/chinese-decision`。它默认使用 `chinese-decision-0.8b`；部署 2B 或 4B 时，把组件配置和调用中的 `model` 都设为对应的检查点 ID。见 [chinese-decision.mjs](../examples/chinese-decision.mjs)。

支持文本 `noul`、`choice`、`score`。每次最多 64 题，choice／score 每题 2–26 项，score 档位描述使用字符串。每题连同共享 state 编译后的输入最多 16,384 tokens。默认超时 10 秒，批量题较多时按本机实测调大。建议先用实际中文样本做离线或影子评估，再决定是否用于生产路由。

### Jev 图片、Box 与长上下文

公共请求结构设有资源安全上限：每种附件最多 16 项，单项最多 16 MiB，所有附件解码后合计最多 64 MiB；模型能力可以更严格。Jev 最多支持 4 张 PNG/JPEG 图片，每张最多 16 MiB、总计最多 16 MiB；图片会被编码为 TypeSafe `assets` 并自动发送 `TypeSafe-Danger-Zone-Images` 请求头。TypeSafe 将图片和 Box 标为实验能力，格式、限制和准确性可能随版本变化。Jev 1.14（或当前映射到 1.14 的 `jev-preview`）支持 `box`，结果中的四条边是 0–1 之间的归一化坐标。通过 `longContext: true` 可显式请求 262k tokens；默认仍按每请求 64k、每题 32k 的常规上限执行。详见[TypeSafe 图片说明](https://docs.typesafe.ai/images)、[Box 说明](https://docs.typesafe.ai/primitives/box)和[上下文限制](https://docs.typesafe.ai/models#long-context)。

## Nace.AI Drex

在 DSH 的 `nace` provider 设置页保存 API Key，凭据引用为 `NACE_API_KEY`。没有 DSH credentials 服务时，插件读取同名进程环境变量。使用官方 API 根地址 `https://console.nace.ai` 时，新选 Nace 首选 `drex-max-v1.2`；服务全局默认仍是 TypeSafe 的 `jev-latest`。创建或轮换 key 见 Nace 的[身份验证说明](https://console.nace.ai/docs/drex/guides/authentication)。

| 托管模型 | 每次请求题数 | Token 限制 | 图片 |
| --- | ---: | --- | --- |
| `drex-max-v1.2` | 512 | 整份请求最多 262,144 tokens，包含 state、所有问题、图片和格式标记 | 最多 8 张 |
| `drex-max-finance` | 512 | 同为整份请求 262,144 tokens；金融模型使用独立服务容量 | 最多 8 张 |

在官方端点上，已有默认、备用路由和显式调用中的 `drex-v2.0`、`drex-max-v1.1` 继续有效。插件用 `drex-max-v1.2` 发起请求，已保存的 ID 保持原样。**原先首选 `drex-v2.0` 的图片请求现在可能发给 Nace，而不再跳到原图片备用模型。** 如果图片应交给别的 provider，请在升级后检查有效路由并调整顺序。若托管调用仍使用 `drex-v1.5` 或 `drex-max`，请改选 `drex-max-v1.2`。

如果通过 `baseURL` 接入兼容服务，按该部署选择模型：插件保留原来的 `drex-v2.0`（仅文本）、`drex-max-v1.1` 和 `drex-max-finance` 目录，按所选原 ID 发送请求。

Drex 可能把 `choice` 或 `score` 分布中的每项概率舍入到四位小数，因此总和可能略高于或低于 1。DSH 仅在偏差不超过逐项舍入的最大误差时重新归一化；更大的偏差仍按常规答案校验规则处理。

`drex-max-v1.2` 和 `drex-max-finance` 均支持 PNG、JPEG、WebP（最多 8 张、每张 16 MiB、总计 32 MiB、单图最高 4,000 万像素），每题最多 255 个 `choice` 选项或 `score` 等级。Nace 执行表中的 token 上限。

Nace 将序列化后的 UTF-8 JSON 请求体限制为 4 MiB，计入 `state`、`questions` 和非空 `images`，但不计顶层 `model`。小图以内联方式发送；内联图像会超出请求体上限时，adapter 只上传足够数量的图片并传递账号级文件引用，不使用 workspace。推理结束后 adapter 会尝试删除上传文件；清理失败时，Nace 默认在 24 小时后清除账号级上传，已删除文件的备份最多还需 35 天清除。对不允许临时上传到第三方服务的图片，不要使用该路径。详见 Nace 的[模型目录](https://console.nace.ai/docs/drex/reference/models)、[请求限制](https://console.nace.ai/docs/drex/reference/limits)、[Drex Max 图片说明](https://console.nace.ai/docs/drex/guides/drex-max)和[数据留存政策](https://console.nace.ai/docs/perception/data-retention)。

单次调用可指定 Nace，不改变服务默认模型：

```ts
const result = await ctx.system1.decide({
  model: { provider: 'nace', model: 'drex-max-v1.2' },
  state: '客户称退款已等待两周，并请求帮助。',
  questions: {
    refund: { type: 'noul', instructions: '客户是否在询问退款？' },
  },
})
```

托管图片输入请选择 `drex-max-v1.2` 或 `drex-max-finance`，并使用请求共享的 `images` 字段：

```ts
const result = await ctx.system1.decide({
  model: { provider: 'nace', model: 'drex-max-v1.2' },
  state: '请检查图片 1。',
  images: [{ mediaType: 'image/jpeg', data: photoBase64 }],
  questions: {
    damaged: { type: 'noul', instructions: '图片 1 中的物品是否损坏？' },
  },
})
```

发送真实请求前，先查看[测试与真实模型验证](testing.md#nace-凭据与真实探针)。

### 文本与图片定位

同一连接也可用于[定位](locate.md)：`drex-max-locate` 查找文本片段（原文最多 28,000 个 Unicode 码点）；`drex-max-box` 查找一张 PNG、JPEG 或 WebP 上的区域（内联 data URL 最多 4,000,000 字符）。两者都将去掉首尾空白后的指令限制在 4,000 个码点；编码输入的 32,768-token 预算由 Nace 执行。定位专用端点不会上传临时文件。Nace 官方端点支持零留存（Zero retention）账号，不记录或存储指令、原文或图片。OAuth 访问令牌缺少 `inference` 权限时返回 `403`；部署未启用该操作时返回 `503`。收到 `403` 后会立即停止兜底。见 [Nace Locate 与 Box 指南](https://console.nace.ai/docs/drex/guides/locate-and-box)。

## meraGPT Decider 1.1

在 `meragpt` 设置页保存 API Key，凭据引用为 `MERAGPT_API_KEY`。默认 API 根地址为 `https://meragpt.com`，可通过 `baseURL` 覆盖。`decider-1` 跟随最新 1.x，也接受旧别名 `sd-1`、`state-decider-1`；要固定版本，请选择 `decider-1.1`。

支持 `noul`、`choice`、`score`，每次最多 64 道题；每题最多 255 个 `choice` 选项或 32 个 `score` 等级。state 与任一单题合计最多 32,768 tokens，图片计入该预算。请求可附带最多 8 张 PNG、JPEG 或 WebP，每张最多 8 MB（8,000,000 字节）。

API 使用预付费额度。发起探针或推理前请确认账户余额；额度不足会返回 HTTP 402。详见 [Decider 接口](https://meragpt.com/docs/decider)和 [meraGPT 真实探针](testing.md#meragpt-凭据与真实探针)。

## Liquid AI

在 `liquid` 设置页保存 API Key，凭据引用为 `LIQUID_API_KEY`。默认 `baseURL` 是 `https://api.liquid.ai/decisions`；自定义地址须包含兼容的路径前缀，插件会追加 `/v1/systemone`。选择 `d1.2` 或 `d1.2-ultra`，默认超时 10,000 ms。

两款模型均支持 `noul`、`choice` 和 `score`。单次最多 128 道题；共享 state、媒体和任一单题合计最多 65,536 tokens。可以在同一请求中附带最多 8 张 PNG/JPEG/WebP 图片与最多 8 段 WAV/MP3 音频，音频总长最多 300 秒。完整 JSON 请求体（含编码后的附件）须小于 4.5 MB（4,500,000 字节）；大附件宜先压缩。格式和后端限制见 [Liquid 接口文档](https://docs.liquid.ai/lfm/models/d1)。

两款模型都已通过真实接口的文本评分、图片分类和音频判断。见[运行探针与实测样例](testing.md#liquid-ai-真实探针)。

### 文本与图片定位

`d1.2` 和 `d1.2-ultra` 均支持[定位](locate.md)的文本与图片输入。每次定位最多返回 16 个匹配；达到上限时会提示可能还有结果。文本部分最多 250,000 个 UTF-8 字节，编码后的整份 JSON 仍须小于 4.5 MB。图片定位只接收一张图片，Liquid 还校验每张图的长宽比（最长边不超过最短边的 100 倍）以及 32 × 32 像素图块数（最多 10,000）。复用原有 Liquid 凭据、端点和超时。详见 [Liquid 定位协议](https://docs.liquid.ai/lfm/models/d1#typed-answers)。

## Cloudflare Clef

文本与图片可选 `clef` 或 `clef-flash`；需要音频或视频时选择 `clef-omni`。向 Cloudflare 托管的 Clef 或 Clef-flash 发送视频会返回 HTTP 422。

在 Cloudflare 控制台创建有 Workers AI 调用权限的 API token，并取得 Account ID。在 Cloudflare 组件中填写 Account ID 和 API Key（即该 token），点「保存设置」。Account ID 也可通过启动进程的 `CLOUDFLARE_ACCOUNT_ID` 配置。

保留默认 API 根地址即可直连 Cloudflare。插件会拼接 `/accounts/{accountId}/ai/run/@cf/cloudflare/{model}`，请求体使用短模型名。包内 adapter 同时接受 `@cf/cloudflare/clef`、`@cf/cloudflare/clef-flash` 和 `@cf/cloudflare/clef-omni`。

```ts
const result = await ctx.system1.decide({
  model: { provider: 'cloudflare', model: 'clef-flash' },
  state: '支付页面持续返回错误。',
  questions: { urgent: { type: 'noul', instructions: '是否需要立即处理？' } },
  timeoutMs: 10000,
})
```

Cloudflare 对每次请求最多接受 64 道题；每道 `choice` 最多 255 个选项，每道 `score` 最多 10 个等级。题号最长 100 个字符，可使用字母、数字、下划线、点和连字符。上下文上限按模型分别为 `clef` 65,536、`clef-flash` 24,576、`clef-omni` 64,000 tokens；长输入可能由后端截断，应在业务侧控制输入长度。统一 `images` 附件支持 PNG、JPEG 和 WebP，每张最大 4 MiB、总计最大 8 MiB，最多 4 张；provider 会转换成 Cloudflare 所需的 base64 data URL。

在 Clef 系列中，音频和视频由 `clef-omni` 处理：音频可用 `audio/wav` 或 `audio/mpeg`，最多 4 段、每段不超过 8 MiB；视频可用 `video/mp4` 或 `video/webm`，最多 2 段、每段不超过 16 MiB。音频与视频解码后合计不超过 16 MiB；音频最长 300 秒、视频最长 60 秒，时长由 Cloudflare 校验，视频按 2 fps 采样。图片的 8 MiB 预算单独计算。附件以不带前缀的 Base64 传入，provider 会添加 data URL 前缀并写入顶层 `audio`、`videos` 字段；其他模型会在发出请求前因不支持媒体而被跳过，沿用现有备用模型链。参见 [Clef 官方接口](https://developers.cloudflare.com/workers-ai/models/clef/)、[Clef-omni 官方接口](https://developers.cloudflare.com/workers-ai/models/clef-omni/)和 [Workers AI REST 入门](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)。

Cloudflare 的公开示例明确展示 `audio/mpeg` 与 `video/mp4`；本包把 WAV 与 WebM 分别映射为 `audio/wav`、`video/webm`，但尚未用账户级 schema 或真实请求验证这两个 MIME 值。首次使用 WAV 或 WebM 前，建议先以小样本验证；MP3 与 MP4 有官方请求示例可参考。

上述 Omni 能力针对 Cloudflare 托管接口。自定义 `baseURL` 必须实现相同的模型和媒体契约；仓库中的本地 Clef 测试包装目前只提供 `clef-flash`。

嵌入使用时可直接创建 provider；`fetch` 可选，用于替换传输或本地协议 fixture：

```ts
import { decideOperation } from 'dsh-system1'
import { createCloudflareProvider } from 'dsh-system1/providers/cloudflare'

const backend = createCloudflareProvider({
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? '',
  apiKey: process.env.CLOUDFLARE_API_TOKEN ?? '',
})
ctx.effect(() => ctx.system1.registerImplementation(decideOperation, 'cloudflare', backend))
```

凭据申请和真实调用探针见[测试与真实模型验证](testing.md#cloudflare-凭据)。

## 启用更多决策服务

在 **组件** 中启用所需服务，保存其凭据或连接设置，再从 **操作 → 决策** 选模型。模型旁的标签显示部署方式和可接收的输入；同一服务的不同模型可以有不同标签。新增组件默认关闭，启用组件不会改动现有主模型和备用顺序。

| 组件（默认实例 ID） | 模型 | 凭据与输入 |
| --- | --- | --- |
| [Google Gemini](#google-gemini)（`gemini`） | `gemini-decision-1` | `GEMINI_API_KEY`；文本、图片、音频、视频、PDF |
| [OpenRouter](#按调用使用-openrouter)（`openrouter`） | Perplexity v1.3、蚂蚁 LingDT 免费线路；按需启用 Liquid d1.3-ultra | `OPENROUTER_API_KEY`；免费线路支持文本，Liquid 另支持图片 |
| [火山方舟](https://docs.volcengine.com/docs/ark/system-one-api?lang=zh)（`volcengine`） | `doubao-seed-2-1-lite-260915` | `ARK_API_KEY`；文本、图片、音频和 MP4 视频；使用 beta 接口 |
| [Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-microsoft-decision)（`microsoft`） | `Microsoft-Decision-1.1` | `AZURE_API_KEY`；文本和图片。另填 Foundry 资源根地址和部署名称 |
| [OpenAI Decisions](https://developers.openai.com/api/docs/guides/decisions)（`openai`） | `gpt-6-luna` | `OPENAI_API_KEY`；文本和图片 |
| [Baseten](https://www.baseten.co/resources/changelog/bison-1-and-groundhog-1-available-on-baseten/)（`baseten`） | `bison-1`、`groundhog-1` | `BASETEN_API_KEY`；文本和图片 |
| [HeyGen](https://www.heygen.com/research/heygen-decision-1)（`heygen`） | `heygen-decision-1`、`heygen-decision-1-turbo` | `HEYGEN_API_KEY`（需 `assets:write`）；文本、图片、音频、视频 |

### Google Gemini

启用 **Gemini Decision 1**，把 AI Studio API Key 保存到该组件的 **连接设置**。独立运行可使用 `GEMINI_API_KEY`。模型支持 `noul`、`choice`、`score`，最多 1,000 题和 262,144 输入 tokens；使用原生 [Gemini Decisions API](https://aistudio.google.com/docs/decisions-api)。

```ts
const result = await ctx.system1.decide({
  model: { provider: 'gemini', model: 'gemini-decision-1' },
  state: '阅读文件，确认是否列了退款期限。',
  documents: [{ mediaType: 'application/pdf', data: pdfBase64 }],
  questions: { refund_deadline: { type: 'noul', instructions: '是否明确列出了退款期限？' } },
})
```

对免费层只提交合成数据或明确允许外发的材料。Gemini 因内容政策拦截整份输入时，DSH 不会转发给备用服务。账号支持情况见 [Google 的地区](https://aistudio.google.com/docs/available-regions)及[模型定价与数据用途](https://aistudio.google.com/docs/models/gemini-decision-1#pricing)。有可用项目后可运行 `pnpm build` 和 `pnpm probe gemini` 发一条合成文本请求。

### 自托管运行时

先自行启动服务，再启用对应组件并选择与服务一致的模型预设。模型不会随插件下载。预设缺省超时 60 秒；如果使用不同本地端口，修改服务根地址，省略 `/v1/systemone`。多个服务可用不同实例 ID 同时挂载。

| 组件 | 本包预设 | 送给该预设的输入 |
| --- | --- | --- |
| [Ollama](https://docs.ollama.com/capabilities/decision)（`ollama`） | `tev1:0.8b`、`laya:322m-multilingual-bf16` | 文本；Ollama 默认 11434。Tev1 需 0.35.0+，Laya 需 0.40.0+ |
| [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md#post-v1systemone-typesafe-compatible-system-one-api)（`llama-cpp`） | `d1-2b-gguf`、`d1-omni-2b-gguf`、`clef-omni-gguf` | 三款均支持文本和图片；两款 d1 支持 MP4，d1-Omni 和 Clef-Omni 支持 WAV。Clef-Omni 需含 [b12920 支持](https://github.com/ggml-org/llama.cpp/releases/tag/b12920)的运行时及相应 GGUF／投影器 |
| [OmAI VLX-Decide](https://huggingface.co/omlab/VLX-Decide-1.0-2B#serve-locally)（`omai`） | `vlx-decide-1.0-2b`、`vlx-decide-1.0-27b` | 文本、图片和 MP4；使用 OmAI 的 CUDA 服务，默认 8000；27B 需要大显存 |
| [Hindsight](https://huggingface.co/hindsight-ai/hs-decide-1-flash)（`hindsight`） | `hs-decide-1-flash` | 对接 Transformers HTTP 服务，文本 |
| 自托管 System One（`local-systemone`） | `compatible` | 文本。填写服务根地址和其实际模型 ID；服务须返回三种原语的 System One 响应 |

默认只允许本机回环地址；远程自托管须明确打开 **允许连接远程自托管服务**，并使用你信任的 HTTPS 服务。「支持本地部署」说明可以本地运行，不代表当前实例已经配置在本机。如果素材只能留在本机，请确认每个选中的模型（包括备用模型）实际都在本机运行。

还没有核实腾讯 WeMM-Decision 4B 原厂服务的公开 HTTP 契约。已有可用的 System One 包装服务时，可先用 `compatible` 跑文本对照；该预设不声明 WeMM 专用图片协议。

## 按调用使用 OpenRouter

启用 OpenRouter 组件，或独立加载 `dsh-system1/providers/openrouter`。插件解析 `OPENROUTER_API_KEY`，可通过 `apiKeyEnv` 指定另一引用。使用专用 OpenRouter API Key；先确认工作空间没有自配或共享的上游供应商凭据（BYOK）。

```ts
import * as openrouter from 'dsh-system1/providers/openrouter'

await ctx.plugin(openrouter, {})
const decision = await ctx.system1.decide({
  state: '顾客要求退还重复扣款。',
  questions: { refund: { type: 'noul', instructions: '顾客是否要求退款？' } },
  model: { provider: 'openrouter', model: 'perplexity/pplx-decider-v1.3:free' },
})
```

免费文本线路可选 `perplexity/pplx-decider-v1.3:free` 和 `antdigital/lingdt-decision-fast-1.0:free`；它们固定上游及版本，只接受费用为零且 `is_byok:false` 的响应。连接设置的付费开关（配置字段 `allowPaidLiquid`）可额外开放 `liquid/d1.3-ultra`，支持文本和图片；只有把这个模型选入调用或路由才会使用它，不能作为免费线路的 OpenRouter 内部备用。费用和 BYOK 响应检查无法撤销已产生的费用。

三条线路均支持 `noul`、`choice`、`score`；逐题拒答或缺少完整概率时检查 `answers[id].status`。OpenRouter 不会将请求改发给同网关的其他模型或供应商；显式传 `model` 也不使用 DSH 配置的备用链。
