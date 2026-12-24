<div align="center">

# dsh-system1

**为 DeepSeek Harness 打造的全能 System1 插件。** 用 `ctx.system1.decide()` 分类、筛选或评分，用[定位](docs/locate.md)找原文片段、图片区域或视频时间段，用[提取](docs/extract.md)读取原文中的具名字段。每项操作都有对应的 Agent 工具。

[![CI](https://github.com/exoticknight/dsh-system1/actions/workflows/check.yml/badge.svg)](https://github.com/exoticknight/dsh-system1/actions/workflows/check.yml) [![npm 版本](https://img.shields.io/npm/v/dsh-system1)](https://www.npmjs.com/package/dsh-system1) [![License](https://img.shields.io/github/license/exoticknight/dsh-system1)](LICENSE) [![Maintained with RED](https://img.shields.io/badge/maintained_with-RED-C1121F)](https://github.com/exoticknight/red)

[![dsh.pub registry 状态](https://dsh.pub/api/badges/exoticknight/dsh-system1.svg)](https://dsh.pub/en/plugins/?q=exoticknight%2Fdsh-system1) [![dsh-plugin.org 收录](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/exoticknight/dsh-system1)
[![dsh-xray 能力卡](https://img.shields.io/endpoint?url=https%3A%2F%2Funstone.github.io%2Fdsh-xray%2Fbadge%2Fexoticknight__dsh-system1.json)](https://unstone.github.io/dsh-xray/p/exoticknight__dsh-system1.html) [![DSH Market 已收录](https://raw.githubusercontent.com/2BingLing/dsh-market/master/assets/readme/badge-listed-zh.svg)](https://dsh.market/) [![Awesome DSH Plugin 已收录](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

简体中文 | [English](README.md)

</div>

## 提供商与模型

先选提供商组件，决定请求发给哪个服务；再选模型，决定由该服务上的哪个模型回答。例如，Cloudflare 是 Clef-Omni 的开发方。使用 Workers AI 时选 Cloudflare 组件；在本机用 llama.cpp 运行同系列权重时选 llama.cpp 组件。

| DSH 提供商组件 | 可选模型 | 部署方式与主要能力 |
| --- | --- | --- |
| TypeSafe（`typesafe`） | `jev-latest`、`jev-preview`、`jev-1.16.0`、`jev-1.14.0`、`jev-1.13.0` | 托管 Jev；支持 PNG/JPEG；`box` 需要 `jev-1.16.0`、`jev-1.14.0` 或 `jev-preview`；可选 262k 上下文。 |
| Cloudflare（`cloudflare`） | `clef`、`clef-flash`、`clef-omni` | Workers AI 或兼容的本地 Clef 服务；支持 PNG/JPEG/WebP；`clef-omni` 还支持音频和视频。 |
| Nace.AI（`nace`） | `drex-max-v2` | 托管 Drex；支持图片，整份请求最多 262,144 tokens。 |
| meraGPT（`meragpt`） | `decider-1`、`decider-1.1` | 托管 Decider 1.1；支持 PNG/JPEG/WebP，state 加任一单题最多 32,768 tokens。 |
| Liquid AI（`liquid`） | `d1.2`、`d1.2-ultra`、`d1.3`、`d1.3-ultra` | 支持文本、图片和 WAV/MP3 音频的托管决策（含多选），以及文本字段提取。 |
| Laya（`laya`） | `auto`、`english`、`multilingual`、`typed-decisions` | 自建 [Laya 服务](https://github.com/NandhaKishorM/laya)；仅支持文本；API Key 可选。 |
| [SenseNova](docs/providers.md#sensenova-decision-4b)（`sensenova`） | `SenseNova-Decision` | 按需启用的本机组件；支持文本、JPEG/PNG、MP4 决策，以及图片框选和视频时间定位。 |
| [Chinese Decision](docs/providers.md#chinese-decision)（`chinese-decision`） | `chinese-decision` | 桌面按需启用；使用服务端部署的模型做文本判断，无需 API Key。 |
| [Gemini](docs/providers.md#google-gemini)（`gemini`） | `gemini-decision-2`、`gemini-decision-1` | 按需启用的托管 API；支持文本、图片、音频、视频和 PDF。 |
| [OpenRouter](docs/providers.md#按调用使用-openrouter)（`openrouter`） | Perplexity Decider v1.3、蚂蚁 LingDT Decision Fast 1.0、Perplexity Decider Flash v1.3 | 按需启用的固定免费线路；发单张 PNG、JPEG 或 WebP 时，选 Flash 或标准版图文预设。 |
| Ollama（`ollama`） | `tev1:0.8b`、`laya:322m-multilingual-bf16`、`nimble:9b-q4_K_M`、`d3:2b-q8_0`、[`clef-flash-local:9b-q8_0`](docs/providers.md#clef-flash-本机预设) | 五款均支持文本；d3 和 Clef Flash 另支持 PNG/JPEG/WebP。Clef Flash 使用已实测的低内存配置。 |
| llama.cpp（`llama-cpp`） | `d1-2b-gguf`、`d1-omni-2b-gguf`、`clef-omni-gguf` | 本地运行时；三款支持图片和 MP4，两款 Omni 另支持 WAV。 |
| OmAI（`omai`） | `vlx-decide-1.0-2b`、`vlx-decide-1.0-27b` | 自托管；文本、图片、MP4。2B 已实测，27B 按同协议兼容。 |
| Hindsight（`hindsight`） | `hs-decide-1-flash` | 自托管；Transformers CPU 服务已实测文本与 JSON 输入。 |
| 自托管 System One（`local-systemone`） | `LemonDecider-4B-v3.2`（inclusionAI）；自定义连接填写服务端模型 ID | LemonDecider 支持文本/JSON 和单张图片；`compatible` 是通用文本连接预设。 |
| 自定义 | — | 实现公开的 provider 契约即可接入。 |

凭据、端点和完整能力限制见[模型服务配置](docs/providers.md)。Liquid 的各版本验证结果见[文本、图片和音频实测](docs/testing.md#liquid-ai-真实探针)。

[System One 模型](https://systemonemodels.org/guides/what-is-a-system-one-model/)是一类决策模型，返回带类型的答案和概率，而不是生成文本。名字借用了 Kahneman 的“快思考”：它们负责门控、路由、评分这类范围明确的判断，写作和推理交给主模型。

| 原语     | 返回结果                                      |
| -------- | --------------------------------------------- |
| `noul`   | 是非判断：命题为真的概率（`probabilityTrue`） |
| `choice` | 候选键和完整概率分布                          |
| `multi_choice` | 零个或多个候选键及每项的独立概率 |
| `score`  | 从 0 开始的期望等级和概率分布                 |
| `box`    | 对象在图片中的归一化边界坐标（取决于模型）    |

服务提供请求与响应校验和逐题结果，支持取消、按次超时和备选模型回退，并返回执行元数据。

## 从 npm 安装

在使用 System One 的项目中安装本包：

```sh
npm install dsh-system1
```

如需在 dsh 中启用随包提供的服务和 provider，请将 npm 包添加到实际运行的 profile。把 `<profile>` 替换为你的 profile 名称：

```sh
dsh plugin --profile <profile> add dsh-system1
```

`dsh plugin` 命令必须指定 profile；安装到一个 profile 不会在其他 profile 中启用该插件。如需从 GitHub 仓库安装，在上述命令中把 `dsh-system1` 替换为 `github:exoticknight/dsh-system1`。

随包提供的 patch 会挂载服务及内置 provider。在 **System One** 设置里打开**决策**、**定位**或**提取**，分别启用操作、选择主模型并排列备用模型。从 DSH 的**组件**列表打开对应服务商子插件，可查看实例的模型，配置端点、密钥和超时。关闭操作并保存会保留配置，重新启用后可直接复用。

决策默认使用 TypeSafe `jev-latest`；未配置的定位和提取默认关闭。每次尝试优先使用调用指定的 `timeoutMs`，否则使用 provider 的配置值或默认值：TypeSafe、Laya、Cloudflare 为 800 ms，meraGPT、Liquid AI 和 Chinese Decision 为 10,000 ms，Nace 为 60,000 ms，SenseNova 为 120,000 ms。每个备用模型都获得完整超时预算，因此总耗时会随链长增加。连接和密钥见[模型服务配置](docs/providers.md)。

已在 DSH `0.2.2-rc.5`、`0.2.3-alpha.4` 和 `0.3.0-rc.1` 验证 Web 设置页与 Agent 工具。`0.3.0-rc.4` 也通过了 Loader、设置服务和工具注册验证。在该版本的 Web 设置页保存提取模型 Liquid AI / d1.3 并启用提取工具后，刷新页面仍能保留这两项设置。从 npm 启动 DSH 0.3 预发布版时，请使用 Node.js 24.22.3 或更高的 24.x，或 26.13.1 或更高的 26.x。参见 [DSH 运行时要求](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.1/docs/upgrade-guide/v0.2.3-alpha.1/node-24-22-3/guide.zh.md)。

在「操作 → 决策」中组合筛选条件，例如「免费线路」和「图片」，再选主模型或备用模型。保存提供商设置后，工作区所有者可以选定一个模型，确认发送合成样例来测试连接。托管服务可能收费。

## 更新内容提示

在 DSH Web 中首次加载新版插件时，会自动展示更新摘要；也可从 System One 插件设置页的“更新内容”入口随时重看。摘要随插件提供，离线可读，“完整发布说明”链接需要联网。

展示记录保存在当前浏览器、当前 DSH 地址下，只保留最后展示的提示 ID。刷新和重启不会重复提示；清除站点数据、更换浏览器或回退再升级后可能再次提示。浏览器存储或跨标签协调不可用时跳过自动提示，仍可手动查看。

## Agent 工具

安装后 agent 可以直接使用 `system1_decide` 工具，无需编写消费插件。主模型可以把是否判断、分类和打分交给 System One，再根据返回的概率决定下一步。该工具使用上面配置的默认服务和模型。

随包提供的 `system1-tool` 组件默认启用，并在决策启用时提供 `system1_decide`。要加入 `system1_locate` 或 `system1_extract`，先启用[定位](docs/locate.md)或[提取](docs/extract.md)、选择主模型，再打开对应的 **Agent 工具**开关。在插件页停用共用组件，或在无界面 profile 将其配置为 `disabled: true`，可移除 Agent 工具而不影响插件调用。参见[决策工具 API](docs/api.md#agent-工具)。

## 消费插件调用

在消费插件项目中使用上面的 npm 命令安装本包，然后声明 `inject: ['system1']`，并导入本包提供的 Cordis 类型扩展：

```ts
import type { Context } from '@deepseek-ai/cordis'
import type {} from 'dsh-system1'

export const inject = ['system1']

export async function apply(ctx: Context) {
  const result = await ctx.system1.decide({
    state: '用户询问退款进度。',
    questions: {
      refund: { type: 'noul', instructions: '用户是否在询问退款？' },
      topic: {
        type: 'choice',
        instructions: '选择主题。',
        criteria: { billing: '账单问题', technical: '技术支持' },
      },
      urgency: {
        type: 'score',
        instructions: '判断紧急程度。',
        criteria: ['一般', '紧急', '非常紧急'],
      },
    },
  })

  if (result.answers.topic.status === 'ok') {
    return result.answers.topic.answer.value // 'billing' | 'technical'
  }
  return result.answers.topic.error
}
```

`noul` 返回 `probabilityTrue`；`choice` 返回候选键及完整分布；`score` 返回期望等级和按 `criteria` 排列的概率；`box` 返回归一化图片边界。它们都是模型输出，阈值和后续动作由消费插件决定。运行故障通过逐题 `status: 'error'` 返回；调用结构无效时抛出 `System1InputError`。

完整契约见 [API 与 provider 开发](docs/api.md)，调用示例见[消费插件示例](examples/consumer.ts)。TypeSafe 支持 `jev-latest`、`jev-preview`、`jev-1.16.0`、`jev-1.14.0` 和 `jev-1.13.0`；其他服务的模型与限制见[模型服务配置](docs/providers.md)。

## 开发

使用 `package.json` 中声明的 Node.js 和 pnpm 版本：

```sh
pnpm install --frozen-lockfile
pnpm verify
```

`pnpm test` 使用本地 fixture 运行插件和 provider 测试，与 CI 相同；`pnpm test <plugin|providers|provider 名>` 只运行其中一部分。托管探针从 `.env.local` 读取凭据，可能消耗账户额度或预付费余额。`pnpm probe laya` 和 `pnpm probe clef-local` 首次运行时自动准备服务；[`pnpm probe sensenova`](docs/testing.md#sensenova-本地探针)连接已单独启动的服务。完整命令见[测试与真实模型验证](docs/testing.md)。

更多内容见[贡献指南](CONTRIBUTING.zh-CN.md)和[发布流程](docs/releasing.md)。

## 许可证

本项目采用 [Apache License 2.0](LICENSE)。
