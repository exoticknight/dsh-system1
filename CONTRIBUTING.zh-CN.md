# 贡献指南

[English](CONTRIBUTING.md) | [简体中文](CONTRIBUTING.zh-CN.md)

## 准备项目环境

使用 Node.js 22.19+（22.x）、24.x 或 26.13.1+（26.x），并安装 `package.json` 中指定版本的 pnpm。然后执行：

```sh
pnpm install --frozen-lockfile
pnpm hooks:install
pnpm verify
```

沿用本机现有工具链和默认缓存位置。依赖发生变化时，同时提交 `package.json` 和 `pnpm-lock.yaml`。

## 项目结构

| 路径                      | 职责                                               |
| ------------------------- | -------------------------------------------------- |
| `src/index.ts`            | Cordis 服务、配置和 Context 声明                   |
| `src/contracts/`          | 消费者与 provider 共用的公开类型                   |
| `src/core/`               | 请求校验、分发、结果校验、超时执行和 provider 生命周期 |
| `src/providers/`          | 各 provider 插件（`typesafe`、`laya`、`cloudflare`）及共用的 System One HTTP 传输 |
| `examples/`               | 消费者与第三方 provider 示例                       |
| `tests/plugin/`           | 使用假 provider 的服务契约与生命周期测试           |
| `tests/providers/`        | 各 provider 的协议、错误和挂载测试，使用本地 HTTP fixture；`clef-local/` 为本地 Clef 测试服务 |
| `tests/shared/`           | 不属于单个 provider 的共享传输测试                 |
| `scripts/`                | 构建与安装包检查；`probe/` 为真实模型和宿主探针 |
| `docs/`                    | 简体中文 API 与发布指南；英文版本使用 `.en.md` 后缀 |

生成的 `lib/` JavaScript、类型声明和 source map 会提交到仓库，供 dsh 直接从 GitHub 安装。提交前钩子会运行 `pnpm build` 并暂存更新后的 `lib/`。提交前请先暂存构建输入；如果发现 source 有未暂存或未跟踪的改动，钩子会停止提交，避免生成物与提交中的源文件不一致。

钩子会跟踪 `src/`、包清单和生产构建使用的 TypeScript 配置：`tsconfig.json`、`tsconfig.client.json`、`tsconfig.build.json`。钩子通过仅用于开发的 `simple-git-hooks` 管理。仓库在 `pnpm-workspace.yaml` 中明确允许它的安装脚本，以便 `pnpm install` 注册维护者钩子。该包不属于 dsh 的运行时依赖。修改钩子配置后，可运行 `pnpm hooks:install` 更新本地钩子。

## 实现约定

- 保持改动小而完整。新增行为先确定属于基础服务、provider 还是消费插件。
- 新增或修改 provider 的变更不得改动 `src/core/**`、公共契约类型或公共 schema 的数值。如有新共享语义需求，应单独记录为 Evolve 契约变更。
- 通用能力优先复用成熟依赖。若编写自有基础设施，应说明现有库无法满足的具体契约或生命周期保证。
- 使用 strict TypeScript、ESM 和 `.js` 相对导入后缀。示例通过公开包导出入口导入。
- provider 将请求视为只读，遵守 `AbortSignal`，归一化结果并保留实际模型及可用用量。
- 针对可观察行为和关键回归进行检查；公共契约变更时同步示例与 API 文档。
- 错误信息应适合展示。凭据、原始服务端响应正文和用户输入不得写入日志或测试快照。

## 提交前检查

```sh
pnpm verify
```

`verify` 会执行类型检查、插件与 provider 测试、构建，以及独立目录中的 tarball 安装和消费者编译。测试使用本地响应，不需要后端凭据。CI 在 Windows/Linux 和 Node 22.19/24 上执行同一命令。

审查清单：确认 provider 专属改动没有修改 `src/core/**`、公共契约类型或公共 schema 的数值。若确需调整其中一项，应作为独立的 Evolve 契约变更审查。

支持的宿主范围见 [package.json](package.json) 的 `engines.dsh`。选用 `dsh.compatibility.dshReleases` 中列出的版本运行 Loader 探针。添加预发布版时还要核对 npm 的 peer 依赖范围：DSH 优先检查 `engines.dsh`，仅验证启动可能漏掉 peer 版本冲突。

```sh
pnpm build
pnpm probe:host <path-to-node_modules/@deepseek-ai/dsh/package.json>
```

修改 provider 协议时，还应按[测试与真实模型验证](docs/testing.md)运行 `pnpm test <provider>` 和对应的真实探针 `pnpm probe <target>`。修改共用的 System One 传输时运行 `pnpm test shared`。单次响应仅作为接口样本；延迟和判断质量需要在实际场景中评估。

提交 PR 时说明问题、行为变化和验证结果。除 GitHub 安装所需的 `lib/` 外，生成物、凭据和本地调研记录由 Git 忽略。发布流程见[发布指南](docs/releasing.md)。
