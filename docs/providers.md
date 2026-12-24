# 模型服务配置

[简体中文](providers.md) | [English](providers.en.md)

在 **System One** 设置的**操作**区，选择某项操作的标签页来设置主模型和备用顺序。从 DSH 的**组件**列表打开对应服务商子插件，在**连接设置**中修改端点、密钥和可选的 `timeoutMs`，或在**模型与能力**中查看该实例支持的输入及已使用它的路由。使用同一实例的操作共享连接设置。

模型按已保存的路由显示「定位 · 主模型」「定位 · 备用 2」等位置；备用序号按整条路由计算，不因更换服务商而重新编号。没有加入任何已保存路由的模型显示「未被选用」。这些专用页面对应随包提供的组件行；修改行内的实例 `id` 仍可用原入口，另行添加的组件行由其插件自行提供设置页。

操作启用后，调用方可通过 `model: { provider, model }` 临时选模。每个模型都获得完整超时预算，包括能力检查和 HTTP 调用。超时依次取调用指定的 `timeoutMs`、所选 provider 的超时设置及其默认值。留空即用默认值。本地模型首次加载和 CPU 推理需要更长的预算时，可调高超时。详见[备用模型](api.md#备用模型)。

| Provider | 模型 | 默认超时 | 默认服务地址 | 凭据引用 |
| --- | --- | ---: | --- | --- |
| `typesafe` | `jev-latest`、`jev-preview`、`jev-1.16.0`、`jev-1.14.0`、`jev-1.13.0` | 800 ms | `https://api.typesafe.ai` | `TYPESAFE_API_KEY` |
| `laya` | `auto`、`english`、`multilingual`、`typed-decisions` | 800 ms | `http://127.0.0.1:8000` | `LAYA_API_KEY`，可选 |
| `sensenova` | `SenseNova-Decision`（本机，可选启用） | 120,000 ms | `http://127.0.0.1:18777` | 无 |
| `chinese-decision` | `chinese-decision`（桌面，可选启用） | 10,000 ms | `http://127.0.0.1:8787` | 无 |
| `meragpt` | `decider-1`、`decider-1.1` | 10,000 ms | `https://meragpt.com` | `MERAGPT_API_KEY` |
| `liquid` | `d1.2`、`d1.2-ultra`、`d1.3`、`d1.3-ultra` | 10,000 ms | `https://api.liquid.ai/decisions` | `LIQUID_API_KEY` |
| `nace` | `drex-max-v2`（托管） | 60,000 ms | `https://console.nace.ai` | `NACE_API_KEY` |
| `cloudflare` | `clef`、`clef-flash`、`clef-omni` | 800 ms | `https://api.cloudflare.com/client/v4` | `CLOUDFLARE_API_TOKEN` |

`jev-1.16.0`、`jev-1.14.0` 和 `jev-1.13.0` 是固定版本。`jev-latest` 指向最新稳定版，`jev-preview` 指向最新发布版；别名映射会随 TypeSafe 更新。需要固定行为时选择版本 ID。详见 TypeSafe 的[模型目录](https://docs.typesafe.ai/models)。

provider 模型目录与能力由本项目显式维护，不会在运行时自动覆盖。跟进上游更新时，先核对官方 changelog、模型页或 schema 的模型 ID、输入格式与限制，再更新对应 provider 的模型目录、能力声明、传输 fixture 和中英文文档；动态别名只跟随模型名称，不代表新能力已同步。价格等上游可变信息不纳入产品契约。

密钥优先通过 DSH credentials 服务解析；宿主没有该服务时读取进程环境。密钥不会回显。在服务组件的设置页填写 API Key 后，与连接参数一起点「保存设置」写入 DSH 凭据存储；留空保存会保留已有密钥。设置页仅在当前值与包默认值不同时显示「已覆盖」，「恢复默认值」会写回包默认值。各独立 provider 插件可用 `id` 和 `apiKeyEnv` 自定义注册名及凭据引用。

## 筛选与测试模型

在「操作 → 决策」中组合筛选条件，例如「免费线路」和「图片」，再选主模型或备用模型。保存提供商设置后，工作区所有者可以选定一个模型，确认发送合成样例来测试连接。托管服务可能收费。

筛选只改变候选列表，保留当前配置。所有条件必须同时满足。「多选」只列出声明支持多选的模型。使用自定义 Liquid 兼容端点时，请确认服务支持多选；连接测试只发送原有的三类题。「免费线路」指 OpenRouter 的固定零价线路；「本地部署」表示支持本地运行，实际请求地址取决于配置。「兼容定位」要求同一提供商实例的同一模型也支持定位；同时选择「视频」等输入条件时，两项操作都必须支持该输入。

连接测试只检查所选决策模型，不走备用线路。结果分项显示决策能力和耗时。上游没有报告实际模型或费用时，这两项保持未知。凭据已配置不代表服务已接受该凭据。宿主必须支持验证所有者身份。

## 本地部署范围

启动、复测与验证边界见[测试与真实模型验证](testing.md)。

Laya 提供[官方本地 HTTP 服务](https://github.com/NandhaKishorM/laya)，可直接接入本插件的 `/v1/systemone` 传输。Laya 0.5.13 已通过 CPU 上的中文多语言探针。Cloudflare 发布了 [Clef-flash 权重和决策推理代码](https://huggingface.co/Cloudflare/clef-flash)；本地运行需要同时加载 backbone 和 joint schema head，普通聊天模型服务不能替代该决策接口。仓库提供的本地包装复刻 Workers AI REST 路径，同一个 `cloudflare` provider 将 `baseURL` 指向本地即可使用；本地 Clef 推理与 Cloudflare Workers AI 云端接口需要分别验证。

TypeSafe 的[公开部署说明](https://docs.typesafe.ai/introduction/quickstart)目前提供托管 API；[模型文档](https://docs.typesafe.ai/models)未提供可据此部署的 Jev 本地发行版。本项目通过真实托管调用验证 TypeSafe，不将本地协议模拟计作 Jev 本地推理。

### SenseNova Decision 4B

1. 在运行 DSH 的机器上，按上游[部署指南](https://github.com/OpenSenseNova/SenseNova-Decision/blob/main/docs/build.md)准备依赖和权重，再从上游仓库目录[启动 HTTP 服务](https://github.com/OpenSenseNova/SenseNova-Decision/blob/main/docs/api.md#启动服务)。使用官方发布的 GGUF 权重时，Linux/macOS 运行 `./run.sh --api`，Windows PowerShell 运行 `.\run.cmd --api`；PyTorch 请用同一指南里的 Safetensors 启动命令。处理 MP4 前按指南配置[视频工具](https://github.com/OpenSenseNova/SenseNova-Decision/blob/main/docs/build.md#视频处理环境)。Q4 量化权重需要额外的运行时适配。
2. 服务就绪后，在 **System One → 组件**启用 **SenseNova**。随包提供的 `system1-sensenova` 默认关闭；无界面 profile 将该组件行的 `disabled` 改为 `false`。实例 ID 默认为 `sensenova`，`baseURL` 默认为 `http://127.0.0.1:18777`，仅接受不带凭据、路径、查询参数或片段的本机回环 HTTP(S) 根地址。`timeoutMs` 默认 `120000`。DSH 连接已运行的服务，启停服务由你单独管理。
3. 在 **操作 → 决策**或**操作 → 定位**选择 **SenseNova Decision 4B**（`SenseNova-Decision`）。如果材料只允许在本机处理，备用路由也要选本机服务。参见[视频定位](locate.md#定位单个视频里的事件)和[本地探针](testing.md#sensenova-本地探针)。

决策接收文本或 JSON 状态，可附加 JPEG/PNG 图片或一段 MP4；图片和视频分开请求。`box` 需要且只接收一张图片。适配器将 `multi_choice` 的每个选项转换为独立 `noul`，合并在同一次调用里，将概率不低于 0.5 的选项列入结果，并将决策结果标为近似。展开后每次最多 256 题。定位每次返回一个预测框或时间段。要从原文读取具名字段，请用 [Liquid 提取](extract.md)。

### Chinese Decision

按[上游部署说明](https://github.com/yanqiangmiffy/chinese-decision#readme)启动提供 `POST /v1/systemone` 的服务。在 DSH Tauri 的 **插件 → System One → 包含的组件** 中启用 **Chinese Decision**，保存服务根地址（默认 `http://127.0.0.1:8787`）。然后在 **操作 → 决策** 选择 **Chinese Decision** 作为主模型或备用。桌面只提供一个 `chinese-decision` 模型，服务端部署哪个检查点就用哪个；换权重后不用改路由。

独立 Cordis 宿主可以显式挂载 `dsh-system1/providers/chinese-decision`。它默认使用 `chinese-decision-0.8b`；部署 2B 或 4B 时，把组件配置和调用中的 `model` 都设为对应的检查点 ID。见 [chinese-decision.mjs](../examples/chinese-decision.mjs)。

支持文本 `noul`、`choice`、`score`。每次最多 64 题，choice／score 每题 2–26 项，score 档位描述使用字符串。每题连同共享 state 编译后的输入最多 16,384 tokens。默认超时 10 秒，批量题较多时按本机实测调大。建议先用实际中文样本做离线或影子评估，再决定是否用于生产路由。

### Jev 图片、Box 与长上下文

公共请求结构设有资源安全上限：每种附件最多 16 项，单项最多 16 MiB，所有附件解码后合计最多 64 MiB；模型能力可以更严格。Jev 最多支持 4 张 PNG/JPEG 图片，每张最多 16 MiB、总计最多 16 MiB。宽和高均须在 280–1568 像素之间；过小的图片请先放大或补边。图片会被编码为 TypeSafe `assets` 并自动发送 `TypeSafe-Danger-Zone-Images` 请求头。TypeSafe 将图片和 Box 标为实验能力，格式、限制和准确性可能随版本变化。插件在 Jev 1.16、1.14 和 `jev-preview` 上提供 `box`，结果中的四条边是 0–1 之间的归一化坐标。通过 `longContext: true` 可显式请求 262k tokens；默认仍按每请求 64k、每题 32k 的常规上限执行。详见[TypeSafe 图片说明](https://docs.typesafe.ai/images)、[Box 说明](https://docs.typesafe.ai/primitives/box)和[上下文限制](https://docs.typesafe.ai/models#long-context)。

## Nace.AI Drex

在 DSH 的 `nace` provider 设置页保存 API Key，凭据引用为 `NACE_API_KEY`。没有 DSH credentials 服务时，插件读取同名进程环境变量。使用官方 API 根地址 `https://console.nace.ai` 时，新选 Nace 首选 `drex-max-v2`；服务全局默认仍是 TypeSafe 的 `jev-latest`。创建或轮换 key 见 Nace 的[身份验证说明](https://console.nace.ai/docs/drex/guides/authentication)。

| 托管模型 | 每次请求题数 | Token 限制 | 图片 |
| --- | ---: | --- | --- |
| `drex-max-v2` | 512 | 整份请求最多 262,144 tokens，包含 state、所有问题、图片和格式标记 | 最多 8 张 |

在官方端点，已保存的 `drex-max-v1.2`、`drex-max-v1.1`、`drex-max-finance`、`drex-v2.0` 及其他[退役 ID](https://console.nace.ai/docs/drex/reference/models#retired-models) 仍可使用。插件保留原设置，向 Nace 请求固定的后继版本 `drex-max-v2`，并以响应中的模型 ID 记录实际执行模型。这些 ID 属于同一条有效路由，不能互为备用，Finance 也不再有独立容量。升级后检查图片的实际路由，必要时用 Max v2 重新校准判断阈值。

如果通过 `baseURL` 接入兼容服务，按该部署选择模型：插件保留原来的 `drex-v2.0`（仅文本）、`drex-max-v1.1` 和 `drex-max-finance` 目录，按所选原 ID 发送请求。

Drex 可能把 `choice` 或 `score` 分布中的每项概率舍入到四位小数，因此总和可能略高于或低于 1。DSH 仅在偏差不超过逐项舍入的最大误差时重新归一化；更大的偏差仍按常规答案校验规则处理。

`drex-max-v2` 支持 PNG、JPEG、WebP（最多 8 张、每张 16 MiB、总计 32 MiB、单图最高 4,000 万像素），每题最多 255 个 `choice` 选项或 `score` 等级。Nace 执行表中的 token 上限。

Nace 将序列化后的 UTF-8 JSON 请求体限制为 4 MiB，计入 `state`、`questions` 和非空 `images`，但不计顶层 `model`。小图以内联方式发送；内联图像会超出请求体上限时，adapter 只上传足够数量的图片并传递账号级文件引用，不使用 workspace。推理结束后 adapter 会尝试删除上传文件；清理失败时，Nace 默认在 24 小时后清除账号级上传，已删除文件的备份最多还需 35 天清除。对不允许临时上传到第三方服务的图片，不要使用该路径。详见 Nace 的[模型目录](https://console.nace.ai/docs/drex/reference/models)、[请求限制](https://console.nace.ai/docs/drex/reference/limits)、[Drex Max 图片说明](https://console.nace.ai/docs/drex/guides/drex-max)和[数据留存政策](https://console.nace.ai/docs/perception/data-retention)。

单次调用可指定 Nace，不改变服务默认模型：

```ts
const result = await ctx.system1.decide({
  model: { provider: 'nace', model: 'drex-max-v2' },
  state: '客户称退款已等待两周，并请求帮助。',
  questions: {
    refund: { type: 'noul', instructions: '客户是否在询问退款？' },
  },
})
```

托管图片输入请选择 `drex-max-v2`，并使用请求共享的 `images` 字段：

```ts
const result = await ctx.system1.decide({
  model: { provider: 'nace', model: 'drex-max-v2' },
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

在 `liquid` 设置页保存 API Key，凭据引用为 `LIQUID_API_KEY`。默认 `baseURL` 是 `https://api.liquid.ai/decisions`；自定义地址须包含兼容的路径前缀，插件会追加 `/v1/systemone`。决策可选 `d1.3`、`d1.3-ultra`、`d1.2` 或 `d1.2-ultra`，默认超时 10,000 ms。

这些决策模型均支持 `noul`、`choice`、`multi_choice` 和 `score`。多选使用 Liquid 官方的 [`choice` 与 `multiple: true`](https://docs.liquid.ai/lfm/models/d1#pick-several-options)。单次最多 128 道题；共享 state、媒体和任一单题合计最多 65,536 tokens。可以在同一请求中附带最多 8 张 PNG/JPEG/WebP 图片与最多 8 段 WAV/MP3 音频，音频总长最多 300 秒。完整 JSON 请求体（含编码后的附件）须小于 4.5 MB（4,500,000 字节）；大附件宜先压缩。格式和后端限制见 [Liquid 接口文档](https://docs.liquid.ai/lfm/models/d1)。

各模型的验证结果见[运行探针与实测样例](testing.md#liquid-ai-真实探针)。

### 文本与图片定位

上述四个 Liquid 模型都支持[定位](locate.md)的文本与图片输入。每次定位最多返回 16 个匹配；达到上限时会提示可能还有结果。文本部分最多 250,000 个 UTF-8 字节，编码后的整份 JSON 仍须小于 4.5 MB。图片定位只接收一张图片，Liquid 还校验每张图的长宽比（最长边不超过最短边的 100 倍）以及 32 × 32 像素图块数（最多 10,000）。复用原有 Liquid 凭据、端点和超时。详见 [Liquid 定位协议](https://docs.liquid.ai/lfm/models/d1#typed-answers)。

要读取命名的文本、数值和日期字段，请另行启用[提取](extract.md)，并给它选择 Liquid 模型。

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

### Google Gemini

在 **组件** 中启用 **Gemini**，到 **连接设置** 保存 AI Studio API Key，再在 **操作 → 决策** 选择 `gemini-decision-2`。若要沿用已校准的阈值，可保留 `gemini-decision-1`。独立宿主可使用 `GEMINI_API_KEY`。Google 的[决策 API](https://aistudio.google.com/docs/decisions-api)提供 `noul`、`choice`、`score`。Decision 2 的 `noul` 覆盖整个 0–1 区间，`score` 的置信度会考虑概率分布的离散程度；切换前请[重新校准阈值](https://aistudio.google.com/docs/decisions-api#calibration-migration)。

此前 Decision 1 的真实探针覆盖文本、PNG/JPEG/WebP、WAV/MP3、MP4/WebM 和 PDF。PDF 使用 `documents: [{ mediaType: 'application/pdf', data }]`，其中 `data` 为 Base64。见[验收记录](testing.md#gemini-真实探针)。

请求会发送给 Google。免费层只提交合成素材或明确允许外发的内容。Gemini 因内容政策拦截整份输入时，DSH 不会把它转发给备用服务。

### 自托管运行时

先自行启动服务，再启用对应组件并选择与服务一致的模型预设。模型不会随插件下载。如果使用不同本地端口，修改服务根地址，省略 `/v1/systemone`。多个服务可用不同实例 ID 同时挂载。

| 组件 | 本包预设 | 送给该预设的输入 |
| --- | --- | --- |
| [Ollama](https://docs.ollama.com/capabilities/decision)（`ollama`） | `tev1:0.8b`、`laya:322m-multilingual-bf16`、`nimble:9b-q4_K_M` | 文本；已在 0.40.21 实测。默认端口 11434，超时 180 秒，以便冷启动 |
| Ollama（`ollama`） | [`d3:2b-q8_0`](https://ollama.com/library/d3:2b-q8_0) | 文本、PNG/JPEG/WebP；在 Windows Ollama 0.40.21 实测。运行 `ollama pull d3:2b-q8_0` 后选择同名预设 |
| Ollama（`ollama`） | [`clef-flash-local:9b-q8_0`](#clef-flash-本机预设) | 文本、PNG/JPEG/WebP；基于官方 Clef Flash Q8_0 权重，使用本机低内存参数 |
| [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md#post-v1systemone-typesafe-compatible-system-one-api)（`llama-cpp`） | `d1-2b-gguf`、`d1-omni-2b-gguf` | 两款均支持文本、PNG/JPEG/WebP、MP4；d1-Omni 另支持 WAV。实测 b12977 和对应投影器，服务端 PATH 需有 FFmpeg 和 FFprobe |
| llama.cpp（`llama-cpp`） | `clef-omni-gguf` | 文本、PNG/JPEG/WebP、WAV、MP4；已在 b12977 实测 [IQ2_XXS 权重和配套 BF16 投影器](https://huggingface.co/PollardWeights/clef-omni-Pollard/tree/f410b0a36942ace2be3114f3ed0a40a67d044a50)，服务端需有 FFmpeg 和 FFprobe |
| [OmAI](https://huggingface.co/omlab/VLX-Decide-1.0-2B#serve-locally)（`omai`） | `vlx-decide-1.0-2b`（本机实测）、`vlx-decide-1.0-27b`（同协议兼容） | 文本、PNG/JPEG/WebP、MP4。默认端口 8000，超时 180 秒 |
| [Hindsight](https://huggingface.co/hindsight-ai/hs-decide-1-flash/tree/1127)（`hindsight`） | `hs-decide-1-flash` | 文本；用原厂 Transformers 服务在 CPU 上实测中文和英文。默认端口 18897，见[启动与探针](testing.md#hindsight-本地探针) |
| 自托管 System One（`local-systemone`） | `LemonDecider-4B-v3.2`（inclusionAI） | 文本/JSON 和一张 PNG、JPEG 或 WebP；WSL CPU 上实测原厂 BF16 HTTP 服务，端口 18174；见[启动和探针](testing.md#lemondecider-本地探针) |
| 自托管 System One（`local-systemone`） | `compatible` | 文本。填写服务根地址和其实际模型 ID；服务须返回三种原语的 System One 响应 |

默认只允许本机回环地址；远程自托管须明确打开 **允许连接远程自托管服务**，并使用你信任的 HTTPS 服务。「支持本地部署」说明可以本地运行，不代表当前实例已经配置在本机。如果素材只能留在本机，请确认每个选中的模型（包括备用模型）实际都在本机运行。

切换到 27B 时，连接启动了 27B 权重的服务。默认核对响应模型名 `VLX-Decide-1.0-27B`；如果启动时用 `--name` 设置了别名，将同一名称填入 **服务端模型 ID**。[OmAI 官方 27B 配置](https://huggingface.co/omlab/VLX-Decide-1.0-27B/tree/0d85262fb80f4682770b68843f38d89717565345)要求 80 GB 显存。

还没有核实腾讯 WeMM-Decision 4B 原厂服务的公开 HTTP 契约。已有可用的 System One 包装服务时，可先用 `compatible` 跑文本对照；该预设不声明 WeMM 专用图片协议。

#### Clef Flash 本机预设

拉取[官方 Clef Flash Q8_0](https://ollama.com/library/clef-flash:9b-q8_0)，再用包内的 [Modelfile](../examples/ollama/clef-flash.Modelfile) 创建本机标签。它复用原权重和图像投影器，只把上下文设为 4,096 token、批大小设为 2,048。

```sh
ollama pull clef-flash:9b-q8_0
ollama create clef-flash-local:9b-q8_0 -f examples/ollama/clef-flash.Modelfile
```

在 Ollama 组件的 **模型预设** 选择 `clef-flash-local:9b-q8_0`。本机参数在 Windows Ollama 0.40.21、RTX 3080 10 GB 上通过文本和图片实测。

## 按调用使用 OpenRouter

在 **组件** 启用 **OpenRouter**，到 **连接设置** 保存 Key，再在 **操作 → 决策** 选模型。也可独立加载 `dsh-system1/providers/openrouter`。默认凭据引用为 `OPENROUTER_API_KEY`；可用 `apiKeyEnv` 指定其他引用。请使用未配置或共享上游供应商凭据（BYOK）的工作空间专用 Key。

```ts
import * as openrouter from 'dsh-system1/providers/openrouter'

await ctx.plugin(openrouter, {})
const decision = await ctx.system1.decide({
  state: '顾客要求退还重复扣款。',
  questions: { refund: { type: 'noul', instructions: '顾客是否要求退款？' } },
  model: { provider: 'openrouter', model: 'perplexity/pplx-decider-v1.3:free' },
})
```

三条已实测的免费线路是 `perplexity/pplx-decider-v1.3:free`、[`antdigital/lingdt-decision-fast-1.0:free`](https://openrouter.ai/antdigital/lingdt-decision-fast-1.0%3Afree) 和 [`perplexity/pplx-decider-flash-v1.3:free`](https://openrouter.ai/perplexity/pplx-decider-flash-v1.3:free)。三者均接受文本或 JSON（序列化为文本），支持 `noul`、`choice`、`score`。

发送单张 PNG、JPEG 或 WebP 时，可选 **Perplexity Decider Flash v1.3**，或显式选用 **Perplexity Decider v1.3（图文）**。在插件调用或 headless 决策配置中，标准版图文的模型引用是 `{ provider: 'openrouter', model: 'perplexity/pplx-decider-v1.3:free-image' }`。这是本地预设，发给 OpenRouter 的仍是 `perplexity/pplx-decider-v1.3:free`。原 ID 仍只接受文本。两个标准版预设共用上游版本，不适合互为主备：文本请求可能发给同一上游两次。需要独立备用时请选其他模型。

请求固定上游，响应必须匹配指定版本，费用为零且 `is_byok:false`。费用和 BYOK 是响应检查，不能阻止或撤销上游已经产生的费用。逐题拒答或缺失概率时看 `answers[id].status`。显式指定 `model` 会跳过 DSH 的备用路由。
