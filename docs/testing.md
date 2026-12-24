# 测试与真实模型验证

[简体中文](testing.md) | [English](testing.en.md)

本项目的检查分三层。前两层不需要凭据或模型服务，由 `pnpm verify` 和 CI 运行；第三层显式调用真实模型。

| 层级 | 命令 | 覆盖范围 |
| --- | --- | --- |
| 插件测试 | `pnpm test plugin` | 服务契约、输入与结果校验、请求/Provider 超时优先级、取消、provider 注册与卸载。使用假 provider，不涉及任何后端协议 |
| Provider 测试 | `pnpm test providers` | 各 adapter 的请求格式、响应归一化、错误脱敏、凭据缺失、插件挂载与卸载，以及所有内置 provider 的目录、能力、超时和各支持原语往返一致性。使用本地 HTTP fixture 或替换的 `fetch` |
| 真实模型探针 | `pnpm probe <target>` | 通过公共服务和 provider 插件入口调用真实模型 |

`pnpm test` 运行前两层；`pnpm test <provider>` 只运行某个 provider，例如 `pnpm test nace`，可同时指定多个。Provider 通用一致性套件位于 `tests/providers/conformance.test.ts`，可用 `pnpm test conformance` 单独运行；新增 provider 时在其中登记模型目录、能力和 fixture，再添加对应的 provider 协议测试文件。

## 真实模型探针

探针读取已构建的 `lib/`，先运行 `pnpm build`，再运行 `pnpm probe <target>`。凭据从仓库根目录的 `.env.local` 读取，该文件被 Git 忽略，探针不会输出凭据值。DSH 插件本身只读取 DSH credentials 或进程环境，不读取 `.env.local`。

| Target | 类型 | 需要 | 可选环境变量 |
| --- | --- | --- | --- |
| `typesafe` | 托管 API | `TYPESAFE_API_KEY` | `TYPESAFE_MODEL`，默认 `jev-1.16.0` |
| `nace` | 托管 API | `NACE_API_KEY` | `NACE_MODEL`，官方端点默认 `drex-max-v2`；`NACE_BASE_URL` |
| `meragpt` | 托管 API | `MERAGPT_API_KEY` | `MERAGPT_MODEL`，默认 `decider-1`；`MERAGPT_BASE_URL` |
| `liquid` | 托管 API | `LIQUID_API_KEY` | `LIQUID_MODEL`，默认 `d1.2`；`LIQUID_BASE_URL` |
| `cloudflare` | 托管 API | `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` | `CLOUDFLARE_MODEL`，默认 `clef-flash` |
| `gemini` | 托管 API | `GEMINI_API_KEY` | `GEMINI_MODEL`，默认 `gemini-decision-2` |
| `openrouter-ant` | 托管 API | `OPENROUTER_FREE_PROBE_API_KEY` | — |
| `sensenova` | 本地服务 | 已启动的 SenseNova HTTP 服务 | `SENSENOVA_BASE_URL`，默认 `http://127.0.0.1:18777` |
| `laya` | 本地服务 | Python；首次运行自动准备 | `LAYA_BASE_URL`、`LAYA_MODEL`（默认 `auto`）、`LAYA_TIMEOUT_MS`、`LAYA_API_KEY` |
| `clef-local` | 本地服务 | Python、Git LFS；首次运行自动准备 | `CLEF_LOCAL_PORT`（默认 `8765`）、`CLEF_DEVICE` |

每个探针都检查：

- `noul`、`choice`、`score` 三道题均为 `ok`，概率在 [0, 1] 内，分布之和为 1；
- 服务报告实际执行的 provider 与模型；
- 预取消返回 `cancelled`，未知模型在网络调用前返回 `unsupported`；启用短超时检查时，1 ms 预算返回 `timeout`。`sensenova` 和 `clef-local` 不发短超时请求，以免服务端留下仍在运行的推理；`gemini`、`nace`、`meragpt` 和 `liquid` 跳过此检查，避免额外使用额度。

`laya` 和 `clef-local` 还会检查 `/health`。`laya` 要求实际模型是服务已加载的 checkpoint，并输出 revision 与设备；`clef-local` 要求固定的权重 revision 并输出量化信息。

退出码：`0` 通过，`1` 结果不符合契约或调用失败，`2` 缺少配置。单次响应只证明调用链路可用，不代表模型质量或延迟基准。

## 新增托管模型的支持门槛

只有在真实端点用有效凭据验证对应模型、三种决策原语以及准备对外标注的每种输入后，才加入正式组件和支持文档。模拟响应、能保存设置或 HTTP 200 都不能替代这一步。验收记录应带实际执行的模型、已测输入和日期。

2026-12-23 在官方端点实测以下版本。每种输入均验证了是非判断、单选和评分。媒体样例使用纯色图片、合成语音、变色视频和退款条款 PDF。

| 实际执行模型 | 已验证输入 | 额外检查 |
| --- | --- | --- |
| `jev-1.16.0` | 文本、400×400 PNG/JPEG | 移动红色矩形后，两个样例的 Box 边缘最大误差为图像边长的 2%。160×160 图片返回 HTTP 400，请按[图片限制](providers.md)调整尺寸。 |
| `drex-max-v2` | 文本、PNG/JPEG/WebP | 三种图片均识别出红色。 |
| `gemini-decision-2` | 文本、PNG/JPEG/WebP、WAV/MP3、MP4/WebM、PDF | 识别视频变色顺序和 21 天退款期限。 |
| `d1.3` | 文本、PNG/JPEG/WebP、WAV/MP3 | 识别了图片颜色和合成语音中提及的动物。 |

火山方舟、Microsoft Foundry、OpenAI Decisions、HeyGen，以及 **经 OpenRouter 调用**的 Liquid d1.3-ultra 仍待实测。

## OpenRouter 候选线路

运行 `node scripts/probe/openrouter-catalog.mjs` 可查询公开决策模型元数据；传模型 ID 可看端点标签和报价。2026-12-23，Perplexity Decider Flash v1.3 对文本和单张 PNG、JPEG 或 WebP 均通过 `noul`、`choice`、`score` 三项测试。四次均返回 Perplexity 的 `perplexity/pplx-decider-flash-v1.3-20261112`，费用为零，且 `is_byok: false`。Perplexity Decider v1.3 标准版也对文本和这三种图片格式通过三项原语测试，返回 `perplexity/pplx-decider-v1.3-20261112`，费用为零且未用 BYOK。两个版本都区分了红、蓝图片及合成图中的「退款处理中」「退款已到账」。Flash 和标准版图文预设追加在原有两个模型选项之后。

其余免费候选尚未加入白名单：LangChain Raven 1 要求对话轨迹，返回 HTTP 422；Respan Span 01 Lite 只接受 Noul，Choice 返回 HTTP 400；NVIDIA Nemotron 3.5 Decision 8B 的上游函数降级，返回 HTTP 400。目录上架不能代替实测。

目录中的 Liquid d1.3、Drex Max v2 和 Jev 1.16 为收费候选。请另行审批，不作为免费线路的自动备用。OpenRouter 组件四个预设均使用上述三条固定免费线路；目录查询不会改动配置。详见 [OpenRouter 决策 API](https://openrouter.ai/docs/guides/features/decisions#discovering-decisions-models)。

## OpenRouter 蚂蚁 LingDT 真实探针

2026-12-10 使用专用免费探针 Key 向 OpenRouter 发送一条合成工单。实际由 Ant Digital 的 `antdigital/lingdt-decision-fast-1.0-20261126` 执行：退款判断、财务分类和扣款次数评分均正确，报告费用为 0，`is_byok:false`。复验：配置 `OPENROUTER_FREE_PROBE_API_KEY`，运行 `pnpm build`、`pnpm probe openrouter-ant`；固定上游和免费价上限，不执行额外的短超时请求。

## Gemini 真实探针

2026-12-09 通过 Google Decisions API 实测 `gemini-decision-1`：9 次请求均返回 `noul`、`choice`、`score` 和完整分布。纯文本判断退款分流，媒体请求不携带提示答案的文本：图片识别红色，音频识别说出的「斑马」，视频识别从绿到蓝的顺序，PDF 识别 21 天退款期限。验证格式为 PNG/JPEG/WebP、WAV/MP3、MP4/WebM、PDF。共报告 6,419 个输入 token 和 0 个输出 token。

在本地 `.env.local` 配置 `GEMINI_API_KEY` 并确认可使用项目额度。运行 `pnpm build` 和 `pnpm probe gemini` 发送一条合成文本请求。媒体探针用 `node scripts/probe/gemini-media.mjs <合成素材目录> [png jpeg webp wav mp3 mp4 webm pdf]`，每种格式各发一条请求。素材名：纯红 `red.png`、`red.jpg`、`red.webp`；朗读 “The animal I saw was a zebra.” 的 `zebra.wav`、`zebra.mp3`；绿屏接蓝屏的 `transition.mp4`、`transition.webm`；写有 “The refund window is 21 days.” 的 `refund.pdf`。

## 本地决策模型实测

2026-12-10 在 Windows 的 Ollama 0.40.21 实测两个本地模型。Tev1 0.8B 用英文退款工单，Laya 322M Multilingual BF16 用中文退款工单；两款都正确返回 `noul`、`choice`、`score` 和完整分布。包含模型冷启动的首次请求分别约 102 秒、119 秒；Ollama 组件默认给 180 秒预算。

模型已下载、Ollama 已启动后，运行 `pnpm build` 和 `node scripts/probe/local-decision.mjs tev1:0.8b http://127.0.0.1:11434`。Laya 中文探针用 `node scripts/probe/local-decision.mjs laya:322m-multilingual-bf16 http://127.0.0.1:11434 . text-zh`。探针经过插件决策服务，并检查三原语输出与预期答案，不仅检查 HTTP 状态。

同一 Windows 运行时的 `d3:2b-q8_0` 通过英文、PNG、JPEG、WebP 探针。保持三道题和选项顺序不变，只将红色 PNG 换成蓝色 PNG，选择「红」的概率从 99.91% 降到 0.11%。RTX 3080 上含加载的首次请求约 13 秒。复验使用 `node scripts/probe/local-decision.mjs d3:2b-q8_0 http://127.0.0.1:11434 <素材目录> text png png-blue jpeg webp`，素材为纯色 `red.png`、`blue.png`、`blue.jpg` 和 `green.webp`。

`nimble:9b-q4_K_M` 在同一运行时通过两条英文工单，均返回三原语、三个分类选项及三个评分等级的完整分布。从重复扣款改为软件崩溃且未扣款时，退款概率从 99.84% 降到 1.50%，分流从财务切换到技术，扣款等级从「至少两次」变为「未扣款」。首次请求约 25 秒；本地回包精度足以直接通过分布校验。

本机启动官方 `clef-flash:9b-q8_0` 时，上下文与自动选定的批大小均为 16,384，约 17 GiB 的 CUDA 计算缓冲区在该 10 GB 卡上分配失败。用 [Clef Flash 本机预设](providers.md#clef-flash-本机预设)复用原权重和投影器后，文本及 PNG/JPEG/WebP 的五次请求全部通过；红 PNG 换成蓝 PNG 时选「红」的概率从 98.17% 降到 1.01%。Ollama 报告 36% CPU / 64% GPU，冷启动请求约 10 秒。复验时将上面的 d3 探针标签改为 `clef-flash-local:9b-q8_0`。

Windows 上拉取 `strands-decider:2b` 和 `pplx-decider-flash:4b` 均被 Ollama 拒绝：该标签要求 MLX，而本机运行时没有 MLX。因此两款不列入已实测预设。

同日在 WSL CPU 上运行 llama.cpp b12977 及官方 GGUF：d1-2B（Q4_K_M + F16 投影器）通过文本、PNG/JPEG/WebP 和 MP4；d1-Omni-2B（Q8_0 + Q8_0 投影器）另通过 WAV。WebP 和 MP4 需要 FFmpeg、FFprobe；两者都放到服务进程的 PATH 后复验通过。该版 llama.cpp 为两款 d1 返回评分中位等级，适配器核对分布后换算为 System1 的期望值；d1-Omni 的真实文本评分从服务返回的 `1` 正确换算为 `0.9677458`。

OmAI 测试只跑 2B：原厂 BF16 权重与 HTTP 服务在 WSL CPU、PyTorch 2.10.0、Transformers 5.17.0 下，通过文本、PNG/JPEG/WebP 和 MP4，5 次合成请求的三种决策均正确。视频识别出了从绿色到蓝色的顺序，耗时约 62 秒，因此 OmAI 默认超时为 180 秒。CPU 验收环境不安装 GPU 专用的 flash-linear-attention 或 causal-conv1d，使用 PyTorch 参考实现。

对同系列的较大本地模型，可根据已实测的小模型确认协议兼容。OmAI 27B 的 HTTP 处理器和输入契约与已测 2B 完全一致，服务启动脚本只调整了默认模型名和批大小，故标为「同协议兼容」。本次没有加载 27B 权重；回包检查覆盖了 27B 预设误连 2B 服务的情况。

媒体探针用 `node scripts/probe/local-decision.mjs <预设> <本机服务根地址> <合成素材目录> text png jpeg webp mp4`；为 `d1-omni-2b-gguf` 另加 `wav`。图片分别用红色 `red.png`、蓝色 `blue.jpg`、绿色 `green.webp`，视频用绿屏接蓝屏的 `transition.mp4`，音频用朗读 “The animal I saw was a zebra.” 的 `zebra.wav`。

本地 Clef-Omni 用 llama.cpp b12977 在 WSL CPU 上启动：

```sh
llama-server -m clef-omni-Pollard-IQ2_XXS.gguf --mmproj mmproj-clef-omni-BF16.gguf -ngl 0 -t 6 -c 2048 -b 2048 -ub 2048 -np 1 --no-warmup
```

选择 `clef-omni-gguf`，探针参数用 `text png jpeg webp wav mp4 png-blue wav-elephant mp4-reverse`。后三项保持问题和选项顺序不变，只替换附件：纯蓝的 `blue.png`、将 zebra 改读为 elephant 的 `elephant.wav`、蓝屏接绿屏的 `reverse.mp4`。九次请求的三种决策均正确；正放和倒放时，模型选择“绿→蓝”的概率从 98.6% 降到 2.6%。

## SenseNova 本地探针

按 [SenseNova 服务配置](providers.md#sensenova-decision-4b)启动服务并等待就绪。上游服务默认在 `http://127.0.0.1:18777/health` 提供健康检查。保持服务运行，另开终端，在本仓库中执行：

```sh
pnpm build
pnpm probe sensenova
```

如已下载上游仓库，运行 `node scripts/probe/sensenova-media.mjs <上游仓库路径>/examples/assets`。它要求中文工单同时命中破损与退款，检查 `parcels.jpg` 中红色包裹的位置和边界框，再核对 `conveyor.mp4` 的颜色顺序和红色包裹出现的时段（约第 2–6 秒）。

2026-12-24 实测：Windows、RTX 3080、上游 `757d60d`、Q4_K_M + F16 视觉投影器。HTTP worker 另加载投影器，FFmpeg 9 使用 `-fps_mode passthrough` 替代已移除的 `-vsync 0`。文本三题、多选和两种图片框检查通过；视频顺序为蓝、红、黄，独立定位返回 1.73–5.32 秒。

探针通过 DSH 适配器发送合成文本，检查 `noul`、`choice`、`score` 和实际返回的模型 ID。若使用不同的回环根地址，在 `.env.local` 或进程环境中设置 `SENSENOVA_BASE_URL`。要检查视频定位，另用[定位示例](locate.md#定位单个视频里的事件)提交一段事件时间已知的短 MP4，对照实际画面核对返回区间。`pnpm test sensenova locate` 使用离线样例检查媒体和多选协议，无须启动模型服务。

## Hindsight 本地探针

在 Linux 或 WSL 的 Python 3.12 环境中，启动 [Hindsight 1127](https://huggingface.co/hindsight-ai/hs-decide-1-flash/tree/1127) 随权重提供的 Transformers 服务。下例使用 CPU，将本次服务的请求窗口设为 4096 tokens：

```sh
python3.12 -m venv .venv-hindsight
. .venv-hindsight/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu 'torch==2.10.0'
pip install 'huggingface-hub>=1.0'
hf download hindsight-ai/hs-decide-1-flash --revision 1127 --local-dir hs-decide-1-flash
pip install './hs-decide-1-flash/serving[server]' 'transformers==5.17.0'
OMP_NUM_THREADS=6 hindsight-decision serve ./hs-decide-1-flash --engine transformers --device cpu --host 127.0.0.1 --port 18897 --max-request-tokens 4096
```

再开一个终端，在本仓库测试中英文退款工单：

```sh
pnpm build
node scripts/probe/local-decision.mjs hs-decide-1-flash http://127.0.0.1:18897 . text text-zh
```

2026-12-10 在 WSL CPU 实测，两个工单的退款判断、财务分流与扣款次数三题均答对，选择和评分均返回完整分布。该 Transformers 服务只接收文本或 JSON 状态。DSH 组件随包提供，默认关闭；运行服务后启用 **Hindsight Decision**，在 **操作 → 决策** 选择 `hs-decide-1-flash`。

## LemonDecider 本地探针

在 Linux 或 WSL 的 Python 3.12 环境启动 [inclusionAI 的 LemonDecider 4B v3.2 原厂 HTTP 服务](https://huggingface.co/inclusionAI/LemonDecider/tree/4193a122beb01e1ecaf796daf288d5f4b949bae9)：

```sh
python3.12 -m venv .venv-lemon
. .venv-lemon/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu 'torch==2.10.0' 'torchvision==0.25.0'
pip install 'huggingface-hub==1.24.0'
hf download inclusionAI/LemonDecider --revision 4193a122beb01e1ecaf796daf288d5f4b949bae9 --local-dir lemondecider-v3.2
pip install -r lemondecider-v3.2/requirements.txt
OMP_NUM_THREADS=4 MKL_NUM_THREADS=4 python lemondecider-v3.2/model.py --serve --device cpu --host 127.0.0.1 --port 18174 --image-max-pixels 65536
```

在 DSH 启用 **自托管 System One**，选择 `LemonDecider-4B-v3.2`。预设默认连接 `http://127.0.0.1:18174`，并检查实际回报的模型 ID。每次可附一张图片。权重本身为 9.08 GB；为 PyTorch 留出额外内存，内存紧张时建议轮流运行大型 CPU 模型。

2026-12-10 在 WSL CPU 用原厂 BF16 权重、PyTorch 2.10.0 和 Transformers 5.17.0 实测：中文 JSON 和红、蓝两张 PNG 的三原语均返回正确结果与完整分布，文本约 14 秒，单图约 19–21 秒。蓝色 JPEG、绿色 WebP 也通过 DSH 实测。图片测试进程在 9.5 GiB 内存上限下的实测峰值为 8.37 GiB。

运行 `pnpm build`，再运行 `node scripts/probe/local-decision.mjs LemonDecider-4B-v3.2 http://127.0.0.1:18174 <素材目录> text-zh png png-blue jpeg webp`。提供纯色 `red.png`、`blue.png`、`blue.jpg` 和 `green.webp`。

## Nace 凭据与真实探针

DSH 的 `nace` provider 将 API Key 存入 DSH credentials，引用名为 `NACE_API_KEY`；真实探针从仓库根目录的 `.env.local` 读取该变量。将密钥写入被 Git 忽略的 `.env.local`，不要提交。探针在官方端点默认使用 `drex-max-v2`；如用 `NACE_BASE_URL` 指定兼容服务，则默认使用 `drex-v2.0`。通过 `NACE_MODEL` 显式指定该部署支持的模型。

运行推理前，可先检查 key 是否有效以及该账户可用的模型。Nace 的只读 `GET /v1/models` 在账户余额为零时也可用，且不计入速率限制（见[身份验证说明](https://console.nace.ai/docs/drex/guides/authentication)和[请求限制](https://console.nace.ai/docs/drex/reference/limits)）：

```sh
curl --fail-with-body https://console.nace.ai/v1/models \
  -H "Authorization: Bearer $NACE_API_KEY"
```

运行 `pnpm build` 后，`pnpm probe nace` 会发送一次真实 `POST /v1/systemone`，包含三道题并可能消耗账户额度；确认可以使用额度后再运行。探针输出不会包含 key。成功响应只确认该 key 和模型的调用链路可用，不代表判断质量或延迟表现。

验证旧 Finance ID 可将 `NACE_MODEL` 设为 `drex-max-finance` 后运行同一探针；官方端点的实际执行模型应为 Max v2。该探针只覆盖文本，图片应通过 `decide()` 的 `images` 字段另行验证。

## meraGPT 凭据与真实探针

在仓库根目录 `.env.local` 配置 `MERAGPT_API_KEY`，可用 `MERAGPT_MODEL` 选择模型（默认 `decider-1`），也可用 `MERAGPT_BASE_URL` 覆盖 API 根地址。`pnpm probe meragpt` 会发送一次同时覆盖三种原语的真实推理请求；为避免额外使用预付费额度，它会跳过短超时推理。运行前确认账户余额；余额不足会返回 HTTP 402。探针不会输出密钥。

## Liquid AI 真实探针

在仓库根目录的 `.env.local` 设置 `LIQUID_API_KEY`。运行 `pnpm build` 后，用 `pnpm probe liquid` 测试默认模型 `d1.2`；要测试其他版本，用 `LIQUID_MODEL` 指定 `d1.3`、`d1.3-ultra` 或 `d1.2-ultra`。探针发送一条含三种原语的合成文本请求，可能使用账户额度。

2026-12-10 通过 Liquid 官方端点实测 `d1.3-ultra`。三次合成请求分别覆盖纯文本、PNG + WAV、JPEG + WebP + MP3，共 10 题全部正确，服务均回报 `d1.3-ultra`。用不同颜色分别检验 JPEG、WebP 是否被正确读取。服务共报告 536 个输入 token、0 个输出 token。这三次请求验证的是决策。定位目录另有 `d1.2`、`d1.2-ultra`、`d1.3` 和 `d1.3-ultra`，验证方式见下文的定位探针。

2026-12-23，四条 Liquid 直连线路均通过多选及[类型化提取](extract.md)验证。四款模型均选中账单与配送，并从一份字段前含补充平面字符的合成发票中读出中文开票方、1234.50 CNY 和 2026-04-03。证据区间按 Unicode 码点切片与原文一致，缺失的邮件地址返回 null。

一次多模态验收中，两款模型各收到一份标记为高优先级的合成工单、一张纯红 PNG 和一段 2.8 秒的英文合成 WAV，内容是「我看见的是一只斑马」。同一请求中分别验证了文本评分、图片分类和音频的是非判断。

| 实际返回的模型 | 高优先级评分（满分 2） | 红色概率 | 录音说「斑马」的概率 | 本次耗时 |
| --- | ---: | ---: | ---: | ---: |
| `d1.2` | 1.9888 | 99.90% | 96.52% | 1.04 秒 |
| `d1.2-ultra` | 1.9996 | 99.91% | 97.61% | 4.78 秒 |

两款模型对「录音说了大象」的反向检查均低于 1.2%。两次成功请求各使用 236 个输入 tokens、0 个输出 tokens，API 报告的总费用约为 0.000015 美元。Ultra 首次返回 HTTP 429，等待后单独重试成功。

2026-12-23，`d1.3` 与 `d1.3-ultra` 均通过定位实测：正确返回 emoji 前缀后的发票号及其原文坐标，并定位 PNG 中的红色矩形。

## 宿主 Loader 探针

在独立目录安装 `dsh.compatibility.dshReleases` 中列出的 DSH 版本，然后运行：

```sh
pnpm build
pnpm probe:host <绝对路径到测试宿主/node_modules/@deepseek-ai/dsh/package.json>
```

探针通过真实 Loader 加载 `cordis.patch.yml`，检查内置 provider 注册、组件中英文标题和描述、设置变更、预取消和卸载。在宿主的工具注册表中，它验证 `system1_decide` 的启停与回退结果，并通过设置单独启停 `system1_locate`，确认纯图片路由会跳过文本请求。探针也通过设置启用 `system1_extract`，再调用本地 HTTP 样例服务读取数值字段。默认不调用外部模型。

运行 `pnpm test extract liquid` 可离线检查提取和多选。

测试 DSH `0.2.3-alpha.4`、`0.3.0-alpha.1`、`0.3.0-rc.1` 或 `0.3.0-rc.4` 时，请使用 Node.js 24.22.3 或以上的 24.x，或 26.13.1 或以上的 26.x。仓库内安装测试宿主时使用 pnpm 的 `--ignore-workspace`：

```powershell
New-Item -ItemType Directory -Force .scratch/local-providers/host | Out-Null
if (-not (Test-Path .scratch/local-providers/host/package.json)) {
  '{"name":"dsh-system1-host-probe","private":true,"version":"0.0.0"}' |
    Set-Content -Encoding utf8 .scratch/local-providers/host/package.json
}
pnpm --dir .scratch/local-providers/host add --ignore-workspace --save-exact @deepseek-ai/dsh@0.3.0-rc.4
```

要测试安装后的 System One 包，在探针命令后追加 `--bundle=<已安装的 dsh-system1/package.json 路径>`。宿主和插件应使用同一套 Cordis、credentials 和 Typert 版本。

pnpm 可能报告 `ERR_PNPM_IGNORED_BUILDS`。Loader 探针不依赖被跳过的原生构建脚本，应检查包是否已安装后单独运行探针。

## Cloudflare 凭据

实时探针会向 Cloudflare 发送实际推理请求。运行前确认账户权限、配额和费用设置适合本次验证。

1. 打开 [Workers AI 控制台](https://dash.cloudflare.com/?to=/:account/ai/workers-ai)，选择 **Use REST API**。
2. 选择 **Create a Workers AI API Token**，保留预填权限（`Workers AI - Read`、`Workers AI - Edit`），创建并复制 token。
3. 在同一页面复制 Account ID。
4. 写入 `.env.local`：

   ```
   CLOUDFLARE_ACCOUNT_ID=<Account ID>
   CLOUDFLARE_API_TOKEN=<token>
   ```

5. 运行 `pnpm build`，再运行 `pnpm probe cloudflare`。`CLOUDFLARE_MODEL=clef` 可验证完整版模型。

三个云端模型均可分别用 `CLOUDFLARE_MODEL` 选择：`clef`、`clef-flash`、`clef-omni`。此探针检查文本推理；视频需向 `clef-omni` 发送单独的 `videos` 请求。验证视频时使用内容顺序相反的短片，并检查答案随内容变化；仅 HTTP 成功不足以确认模型读取了视频。

## 本地服务

`pnpm probe laya` 和 `pnpm probe clef-local` 按需准备环境，只准备被测 target 所需的内容：

1. 端点已有服务应答 `/health` 时直接使用，等待模型加载完成，探针结束后不停止它。
2. 否则（仅限 `127.0.0.1`/`localhost`）：虚拟环境不存在时创建并安装固定依赖；模型不存在时在此时下载；随后在后台启动服务，日志写入 `serve.log`，就绪后探测，结束后停止服务。

所有内容位于被 Git 忽略的 `.scratch/local-providers/<laya|cloudflare>/`，沿用工具默认缓存位置，服务只绑定 `127.0.0.1`。`PYTHON` 可指定创建虚拟环境用的解释器。

### Laya

[官方服务](https://github.com/NandhaKishorM/laya)直接实现 `/v1/systemone`。固定依赖为 `laya[serve]==0.5.13` 与 `torch==2.14.1+cpu`，已在 Python 3.13 上通过本地探针验证。服务以 CPU 启动（`LAYA_DEVICE` 可改），预加载 `multilingual`；官方服务首次启动时自行下载 checkpoint。探针使用中文样例，`auto` 路由到该 checkpoint；其他模型可能被懒加载。

Laya 响应顶层的 `model` 是服务名 `laya-rl-agent`，插件优先使用 `routing.model` 作为实际执行模型。

### Clef

[官方 Clef-flash 发行版](https://huggingface.co/Cloudflare/clef-flash)提供权重和 Python 决策函数，没有 HTTP 服务。`tests/providers/clef-local/serve.py` 是复刻 Workers AI REST 路径的薄包装，backbone 使用 NF4 double quant（计算精度 BF16），joint schema head 保留 BF16。本地结果与云端部署的精度和实现不等同，云端仍用 `pnpm probe cloudflare` 验证。

同一个 `cloudflare` provider 可连接本地包装：`baseURL` 设为 `http://127.0.0.1:8765/client/v4`，Account ID 和 token 填任意占位值。需要同时使用云端与本地时，以不同 `id` 挂载两份。

- 依赖：`tests/providers/clef-local/requirements.txt`（CUDA 12.8 wheel，Windows/Python 3.13）。
- 模型：固定 revision `17f0b0ad64efb65d273590632833508766b2aae6`，原始权重约 19 GB。首次探针用 Git LFS 下载到 `.scratch/local-providers/cloudflare/model`，支持断点续传，需要预先安装 Git LFS。下载完成后权重在工作区和 `.git/lfs` 中各占一份，约需 40 GB；`lfs fsck` 通过后可删除 `model/.git/lfs/objects` 释放约一半空间，之后无法再用 `lfs fsck` 校验。
- 设备：默认 `cpu`，`CLEF_DEVICE=cuda:0` 使用 GPU，需要足够显存。

服务本身从不下载权重，`--model-path`（或 `CLEF_MODEL_PATH`）必填，启动前检查固定提交和代码、配置文件的清洁状态。手动运行：

```powershell
& .scratch/local-providers/cloudflare/venv/Scripts/python.exe -I tests/providers/clef-local/serve.py --model-path .scratch/local-providers/cloudflare/model --device cpu --port 8765
```

CPU 加载约 1 分钟，单次推理约 1 分钟，探针最长等待 300 秒。包装的输入上限为 4096 tokens，不模拟云端配额、认证或并发。

## TypeSafe

[官方文档](https://docs.typesafe.ai/introduction/quickstart)只提供托管 API，没有可部署的 Jev 本地发行版。在 `.env.local` 中设置 `TYPESAFE_API_KEY` 后运行 `pnpm probe typesafe`。

## 定位验证

运行 `pnpm test locate` 即可在无凭据的环境重放 Nace 和 Liquid 的文本、图片响应样例。测试覆盖非 BMP 字符后的重复原文、两个框的像素坐标、合法空结果与缺失结果列表、取消与兜底以及撤下 Agent 工具，也检查视频路由、从 0 开始的小数秒、非法时间段和 Agent 视频调用。实际视频推理可按 [SenseNova 本地探针](#sensenova-本地探针)另行核对。

发送托管探针前，先确认材料允许发给该 provider，且账号有授权的额度。Nace 的免费模型列表请求可检查凭据，但不会运行定位端点。要做一次小型实测，请先启用定位，再显式选定模型，用[定位消费插件示例](../examples/locate.ts)发送合成文本或一张栅格图片。
