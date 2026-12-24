import { OPENROUTER_FREE_MODEL, OPENROUTER_FLASH_FREE_MODEL, OPENROUTER_ANT_FREE_MODEL, OPENROUTER_STANDARD_IMAGE_PRESET } from '../providers/openrouter/presets.js'
import { decisionInputKinds, decisionInputs } from '../contracts/decision-inputs.js'
import { localSystemOnePreset, type LocalSystemOneModel } from '../providers/local-systemone/models.js'
import {
  createElement as h,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { CHINESE_DECISION_DESKTOP_MODEL, CHINESE_DECISION_DEFAULT_BASE_URL } from '../providers/chinese-decision/models.js'
import { bundledProviderId, bundledProviderModules, isLocalProvider } from '../bundled-providers.js'
import type { BundledProviderId } from '../bundled-providers.js'
import { normalizeSenseNovaBaseURL, SENSENOVA_BASE_URL } from '../providers/sensenova/config-fields.js'
import { LIQUID_BASE_URL } from '../providers/liquid/models.js'
import {
  COMPATIBLE_OMAI, HINDSIGHT_LOCAL_BASE_URL, SUPPORTED_OMAI, VERIFIED_HINDSIGHT, VERIFIED_LEMONDECIDER, VERIFIED_LLAMA_CPP, VERIFIED_OLLAMA,
} from '../providers/local-systemone/support.js'
import type { OperationCatalogEntry } from '../contracts/operation.js'
import { projectCatalog, settingsRemote } from '../settings-wire.js'
import type { ProviderComponentBinding, SettingsCatalog } from '../settings-wire.js'
import { ProviderConnectionTest } from './connection-test.js'
import { describeCandidate, previewRoute, routeScope } from './operation-routes.js'
import { providerComponent, providerModels } from './provider-instance.js'
import { filterModelOptions, type ModelFilter } from './model-filters.js'
import {
  Button,
  IconInfoOutlineRegular,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
  IconPlusOutlineRegular,
  IconTrashOutlineRegular,
  Menu,
  SegmentedTabs,
  SettingsForm,
  SettingsFormModel,
  SettingsSecretField,
  SettingsValueField,
  Switch,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type {
  SettingsFieldSpec,
  SettingsFieldState,
  SettingsFormLabels,
  SettingsFormScope,
  SettingsFormShell,
  SettingsSecretSpec,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import {
  addFallbackModel,
  fallbackModelsValid,
  moveFallbackModel,
  readFallbackModels,
  removeFallbackModel,
  updateFallbackModel,
} from './fallback-models.js'
import type { FallbackModelDraft } from './fallback-models.js'
import { overriddenAgainstDefault } from './overrides.js'
import { ReleaseNotesOverlay } from './release-notes-overlay.js'
import { requestManualReleaseNotes } from './release-notes.js'

const NS = 'dsh-system1'
const PACKAGE = 'dsh-system1'

const en = {
  coreSummary: 'Choose a default model and ordered fallbacks, then configure each provider below.',
  provider: 'Provider',
  providerTypesafe: 'TypeSafe',
  providerLaya: 'Laya',
  providerChineseDecision: 'Chinese Decision',
  providerMeraGpt: 'meraGPT',
  providerLiquid: 'Liquid AI',
  providerNace: 'Nace.AI',
  providerCloudflare: 'Cloudflare',
  providerGemini: 'Gemini',
  geminiSummary: 'Evaluate text and media with Google’s Decisions API.',
  geminiPrivacy: 'Requests are sent to Google. For free-tier projects, only send synthetic inputs or material you are allowed to share.',
  providerOpenRouter: 'OpenRouter',
  openrouterSummary: 'Use pinned free routes. Perplexity Decider Flash and the standard text-and-image preset accept one PNG, JPEG, or WebP image.',
  openrouterText: 'Perplexity Decider v1.3 (text only)',
  openrouterStandardImage: 'Perplexity Decider v1.3 (text and image)',
  openrouterKeyHint: 'Use a dedicated OpenRouter key from a workspace with no configured or shared upstream provider credentials (BYOK).',
  freeRoute: 'Free route',
  filterModels: 'Filter models',
  filterLocal: 'Local',
  filterMulti: 'Multi-select',
  filterLocate: 'Also supports Locate',
  clearFilters: 'Clear filters',
  matches: 'Providers: {providers} · Models: {models}',
  noMatches: 'No active models match. Clear a filter or enable a provider below.',
  noFreeProvider: 'Enable the OpenRouter component below to see free routes.',
  filteredRoute: 'Current selection is outside the filter. It stays in use until you change it.',
  enableToTest: 'Connection testing requires a running provider instance.',
  providerOllama: 'Ollama',
  providerLlamaCpp: 'llama.cpp',
  providerOmAI: 'OmAI',
  providerHindsight: 'Hindsight',
  providerLocalSystemOne: 'Self-hosted System One',
  lemonDeciderPreset: 'LemonDecider 4B v3.2 (inclusionAI, native HTTP)',
  deploymentLocal: 'Local deployment supported',
  protocolCompatible: 'Protocol compatible',
  deploymentHosted: 'Hosted API',
  runtimeSummary: 'Connect to a decision model running on a server you manage.',
  runtimeEndpoint: 'Service base URL',
  runtimeEndpointHint: 'Enter the address of the running service. The plugin appends /v1/systemone.',
  runtimeModel: 'Model preset',
  runtimeModelHint: 'Choose the model and runtime capabilities for this instance.',
  clefFlashOllamaHint: 'Official Clef Flash Q8_0 weights with a local Modelfile: 4,096-token context, batch 2,048. Create that tag in Ollama before using it.',
  upstreamModel: 'Server model ID',
  upstreamModelHint: 'Set this only if the server requires a specific identifier or you selected the custom preset.',
  allowRemoteEndpoint: 'Allow a remote self-hosted endpoint',
  allowRemoteEndpointHint: 'Use HTTPS. Request inputs will be sent to this server.',
  timeoutGenericHint: 'Applies when the request has no timeout. Leave blank for the provider default.',
  providerUnknown: 'Unavailable provider',
  model: 'Default model',
  fallbackModels: 'Fallback models',
  fallbackHint: 'Tried in order when the default model fails.',
  fallbackRequired: 'Choose a service and model for each fallback.',
  fallbackModel: 'Fallback model',
  fallbackChooseService: 'Choose a service',
  fallbackChooseModel: 'Choose a model',
  fallbackAdd: 'Add fallback model',
  fallbackUp: 'Move up',
  fallbackDown: 'Move down',
  fallbackRemove: 'Remove',
  timeout: 'Provider timeout (ms)',
  defaultHint: 'Used when a decision request does not specify a model.',
  operationDefaultHint: 'Used when the caller does not specify a model.',
  operationDirectory: 'Operations',
  providerInstanceId: 'Instance ID',
  providerModels: 'Models and capabilities',
  providerModelsUnavailable: 'No models are registered for this instance.',
  providerInstanceUnavailable: 'The running provider instance is unavailable.',
  routePreview: 'Routing by input',
  emptyRoute: 'Not configured',
  directoryUnavailable: 'The live provider directory is unavailable. Reconnecting…',
  noProviders: 'Enable a provider component below to see its models here.',
  crossProviderWarning: 'If a request falls back to another provider, that provider may receive the same input.',
  unavailableModel: 'Unavailable',
  chooseDeployment: 'Deployment name',
  declaredSupport: 'Declared support',
  modelSupports: 'Supports: {inputs}',
  modelRoutePrimary: '{operation} · Primary model',
  modelRouteFallback: '{operation} · Fallback {index}',
  unusedModel: 'Not selected',
  connectionSettings: 'Connection settings',
  agentTool: 'Agent tool',
  agentToolEnabled: 'Available to the agent',
  agentToolDisabled: 'Off',
  agentToolUnavailable: 'Enabled in settings · main model unavailable',
  agentToolUnmounted: 'Enabled in settings · tool not registered',
  agentToolNeedsPrimary: 'Choose an available main model before turning on the Agent tool.',
  agentToolLegacy: 'Manage the decision tool in the component list below.',
  agentToolFeatureOff: 'Operation off · tool preference retained',
  featureEnable: 'Enable {operation}',
  featureSwitchHelp: 'Takes effect when you save. Turning it off keeps your model and Agent settings.',
  featureOff: 'This operation is off. The route stays saved but does not run.',
  routeVersionMismatch: 'This saved route belongs to a different feature version. Review the models before saving a route for this version.',
  clearModel: 'Clear main model',
  timeoutTypesafeHint: 'Applies when a request has no timeout. Leave blank to use TypeSafe’s 800 ms default.',
  timeoutLayaHint: 'Applies when a request has no timeout. Leave blank to use Laya’s 800 ms default.',
  timeoutMeraGptHint: 'Applies when a request has no timeout. Leave blank to use meraGPT’s 10,000 ms default.',
  timeoutNaceHint: 'Applies when a request has no timeout. Leave blank to use Nace’s 60,000 ms default.',
  timeoutCloudflareHint: 'Applies when a request has no timeout. Leave blank to use Cloudflare’s 800 ms default.',
  feedbackPrompt: 'Need help or a provider/model you would like to use?',
  providerFeedbackPrompt: 'Having trouble configuring this provider?',
  reportIssue: 'Report a problem',
  requestProvider: 'Request a provider',
  requestModel: 'Request a model',
  reset: 'Reset to package default',
  overridden: 'Overridden',
  save: 'Save settings',
  saving: 'Saving…',
  saveFailed: 'DSH did not accept these settings. Check the values and try again.',
  loading: 'Loading settings…',
  unavailable: 'Settings are unavailable while this component is not loaded.',
  readOnly: 'This DSH profile does not allow settings changes.',
  required: 'Choose a service and model.',
  invalidTimeout: 'Enter a whole number from 1 to 2147483647.',
  key: 'API Key',
  keyHint: 'Stored in DSH credentials and never shown here. Leave blank to keep the saved key.',
  layaKeyHint: 'Optional for a local Laya server without authentication. If LAYA_API_KEY is set, enter that key. Leave blank to keep the saved key.',
  keyStatusConfigured: 'Configured',
  keyStatusMissing: 'Not configured',
  keyStatusUnavailable: 'Unavailable',
  keyReadOnly: 'The current credential source is read-only.',
  keyUnavailable: 'The DSH credential service is unavailable.',
  typesafeSummary: 'Configure the TypeSafe endpoint and its API Key.',
  layaSummary: 'Configure the Laya endpoint and optional API Key.',
  providerSenseNova: 'SenseNova',
  senseNovaSummary: 'Use SenseNova Decision 4B for local decisions, object detection and video time ranges.',
  senseNovaEndpointHint: 'Start the local server, then enter its root URL, for example http://127.0.0.1:18777.',
  senseNovaTimeoutHint: 'Milliseconds. Defaults to 120,000. Longer videos may need more time.',
  senseNovaInvalid: 'Enter a loopback HTTP or HTTPS address without a path.',
  chineseDecisionSummary: 'Connect a self-hosted Chinese Decision server.',
  chineseDecisionEndpoint: 'Service base URL',
  chineseDecisionEndpointHint: 'Enter the server base URL. DSH uses the model deployed there. No API key is required.',
  chineseDecisionTimeoutHint: 'Milliseconds. Defaults to 10,000; increase it for larger checkpoints or batches.',
  liquidSummary: 'Use Liquid AI for decisions (including multi-select), location, and typed text extraction.',
  liquidEndpoint: 'Liquid AI API base URL',
  liquidEndpointHint: 'Include /decisions in the base URL. The plugin appends /v1/systemone.',
  timeoutLiquidHint: 'Leave blank to use Liquid AI’s 10,000 ms default.',
  meragptSummary: 'Configure meraGPT and its API Key.',
  naceSummary: 'Configure Nace.AI Drex and its API Key.',
  typesafeEndpoint: 'TypeSafe API base URL',
  typesafeEndpointHint: 'The TypeSafe System One endpoint is appended automatically.',
  layaEndpoint: 'Laya server base URL',
  layaEndpointHint: 'Use the base URL of a Laya server exposing POST /v1/systemone.',
  meragptEndpoint: 'meraGPT API base URL',
  meragptEndpointHint: 'Use the meraGPT API root; POST /v1/systemone is appended automatically.',
  naceEndpoint: 'Nace API base URL',
  naceEndpointHint: 'Enter the Nace API root. The plugin adds /v1/systemone for Decision, /v1/locate for text Locate, or /v1/box for image Locate.',
  naceImageRetentionHint: 'For Drex Max decisions above the 4 MiB request limit, the plugin may upload some images as temporary files. DSH attempts deletion after each call; Nace keeps uploads for 24 hours by default, and backup removal can take up to 35 days. Image Locate sends its image inline.',
  cloudflareSummary: 'Configure the Cloudflare API endpoint, account, and API token.',
  cloudflareEndpoint: 'Cloudflare API base URL',
  cloudflareEndpointHint: 'Use the Cloudflare API v4 base URL.',
  cloudflareAccountId: 'Cloudflare account ID',
  cloudflareAccountIdHint: 'Enter the 32-character account ID, or leave blank to use CLOUDFLARE_ACCOUNT_ID.',
  invalidEndpoint: 'Enter a full HTTP or HTTPS URL.',
  invalidAccountId: 'Enter a 32-character Cloudflare account ID, or leave it blank to use the environment variable.',
  modelAuto: 'Auto route by language',
  modelEnglish: 'English checkpoint',
  modelMultilingual: 'Multilingual checkpoint',
  modelTypedDecisions: 'Typed-decisions checkpoint',
  releaseLanguage: 'en',
  releaseMigration: 'Migration notes',
  releaseTitle: "System1 · What's New",
  releaseEntry: 'Release notes',
  releaseAdded: 'New',
  releaseImproved: 'Improved',
  releaseFixed: 'Fixed',
  releaseClose: 'Close',
  releaseLink: 'Full release notes',
  releaseAcknowledge: 'Got it',
}

const zh = {
  coreSummary: '选择默认模型和按顺序尝试的备用模型，再到下方配置各 provider。',
  provider: '服务商',
  providerTypesafe: 'TypeSafe',
  providerLaya: 'Laya',
  providerChineseDecision: 'Chinese Decision',
  providerMeraGpt: 'meraGPT',
  providerLiquid: 'Liquid AI',
  providerNace: 'Nace.AI',
  providerCloudflare: 'Cloudflare',
  providerGemini: 'Gemini',
  geminiSummary: '通过 Google 决策 API 评估文本及媒体。',
  geminiPrivacy: '请求会发送给 Google。免费层只提交合成素材或明确允许外发的内容。',
  providerOpenRouter: 'OpenRouter',
  openrouterSummary: '使用固定免费线路。Perplexity Decider Flash 和标准版图文预设均可接收单张 PNG、JPEG 或 WebP 图片。',
  openrouterText: 'Perplexity Decider v1.3（纯文本）',
  openrouterStandardImage: 'Perplexity Decider v1.3（图文）',
  openrouterKeyHint: '使用未配置或共享上游供应商凭据（BYOK）的工作空间专用 OpenRouter Key。',
  freeRoute: '免费线路',
  filterModels: '筛选模型',
  filterLocal: '本地部署',
  filterMulti: '多选',
  filterLocate: '兼容定位',
  clearFilters: '清除筛选',
  matches: '{providers} 个提供商 · {models} 个选项',
  noMatches: '已启用的模型中没有匹配项。请减少筛选条件，或在下方启用相应组件。',
  noFreeProvider: '请在下方启用 OpenRouter 组件，再查看免费线路。',
  filteredRoute: '当前选择不符合筛选条件。未更改选择前，仍沿用原配置。',
  enableToTest: '读取到运行中的服务商实例后即可测试连接。',
  providerOllama: 'Ollama',
  providerLlamaCpp: 'llama.cpp',
  providerOmAI: 'OmAI',
  providerHindsight: 'Hindsight',
  providerLocalSystemOne: '自托管 System One',
  lemonDeciderPreset: 'LemonDecider 4B v3.2（inclusionAI · 原厂 HTTP）',
  deploymentLocal: '支持本地部署',
  protocolCompatible: '同协议兼容',
  deploymentHosted: '托管 API',
  runtimeSummary: '连接到你管理的决策模型服务。',
  runtimeEndpoint: '服务根地址',
  runtimeEndpointHint: '填写正在运行的服务地址，插件会追加 /v1/systemone。',
  runtimeModel: '模型预设',
  runtimeModelHint: '选择该实例实际运行的模型和能力。',
  clefFlashOllamaHint: '基于官方 Clef Flash Q8_0 权重的本机预设：上下文 4,096 token，批大小 2,048。使用前请用 Modelfile 在 Ollama 中创建此标签。',
  upstreamModel: '服务端模型 ID',
  upstreamModelHint: '服务端要求特定标识符，或选用自定义预设时填写。',
  allowRemoteEndpoint: '允许连接远程自托管服务',
  allowRemoteEndpointHint: '使用 HTTPS。请求输入会发送到该服务器。',
  timeoutGenericHint: '请求未指定超时时使用。留空采用该服务的默认值。',
  providerUnknown: '暂不支持的服务',
  model: '默认模型',
  fallbackModels: '备用模型',
  fallbackHint: '默认模型失败时按顺序依次尝试。',
  fallbackRequired: '请为每个备用项选择服务和模型。',
  fallbackModel: '备用模型',
  fallbackChooseService: '选择服务',
  fallbackChooseModel: '选择模型',
  fallbackAdd: '添加备用模型',
  fallbackUp: '上移',
  fallbackDown: '下移',
  fallbackRemove: '删除',
  timeout: 'Provider 超时（毫秒）',
  defaultHint: '决策请求未指定模型时使用。',
  operationDefaultHint: '调用方未指定模型时使用。',
  operationDirectory: '操作',
  providerInstanceId: '实例 ID',
  providerModels: '模型与能力',
  providerModelsUnavailable: '当前实例未注册模型。',
  providerInstanceUnavailable: '暂无法读取正在运行的服务商实例。',
  routePreview: '各类输入的路由顺序',
  emptyRoute: '未配置',
  directoryUnavailable: '暂时无法读取运行时目录，正在重新连接…',
  noProviders: '启用下方相应的服务组件后，可在这里查看模型。',
  crossProviderWarning: '切换到其他服务商兜底时，该服务商可能接收同一份输入。',
  unavailableModel: '不可用',
  chooseDeployment: '部署名称',
  declaredSupport: '声明支持',
  modelSupports: '支持：{inputs}',
  modelRoutePrimary: '{operation} · 主模型',
  modelRouteFallback: '{operation} · 备用 {index}',
  unusedModel: '未被选用',
  connectionSettings: '连接设置',
  agentTool: 'Agent 工具',
  agentToolEnabled: 'Agent 可调用',
  agentToolDisabled: '关闭',
  agentToolUnavailable: '配置已开启 · 主模型不可用',
  agentToolUnmounted: '配置已开启 · 工具尚未注册',
  agentToolNeedsPrimary: '请选择可用的主模型，再开启 Agent 工具。',
  agentToolLegacy: '请在下方组件列表中管理原有决策工具。',
  agentToolFeatureOff: '操作已关闭 · 工具偏好保留',
  featureEnable: '启用{operation}',
  featureSwitchHelp: '保存设置后生效。关闭会保留模型和 Agent 工具设置。',
  featureOff: '此操作已关闭。已保存的路由不会执行。',
  routeVersionMismatch: '已保存的路由属于其他版本。请核对所选模型，再保存当前版本的路由。',
  clearModel: '清除主模型',
  timeoutTypesafeHint: '请求未单独指定超时时使用。留空采用 TypeSafe 默认值 800 毫秒。',
  timeoutLayaHint: '请求未单独指定超时时使用。留空采用 Laya 默认值 800 毫秒。',
  timeoutMeraGptHint: '请求未单独指定超时时使用。留空采用 meraGPT 默认值 10,000 毫秒。',
  timeoutNaceHint: '请求未单独指定超时时使用。留空采用 Nace 默认值 60,000 毫秒。',
  timeoutCloudflareHint: '请求未单独指定超时时使用。留空采用 Cloudflare 默认值 800 毫秒。',
  feedbackPrompt: '遇到问题，或缺少想用的提供商/模型？',
  providerFeedbackPrompt: '配置此提供商时遇到问题？',
  reportIssue: '反馈问题',
  requestProvider: '请求接入提供商',
  requestModel: '请求添加模型',
  reset: '恢复默认值',
  overridden: '已覆盖',
  save: '保存设置',
  saving: '保存中…',
  saveFailed: 'DSH 未接受这些设置，请检查数值后重试。',
  loading: '正在读取设置…',
  unavailable: '组件未加载时无法读取设置。',
  readOnly: '当前 DSH 配置文件不允许修改设置。',
  required: '请选择服务和模型。',
  invalidTimeout: '请输入 1 到 2147483647 之间的整数。',
  key: 'API Key',
  keyHint: '密钥保存在 DSH 凭据存储中，页面不会读取；留空会保留已保存的密钥。',
  layaKeyHint: '本地 Laya 未启用鉴权时可留空；配置了 LAYA_API_KEY 时需要填写。密钥不会回显，留空会保留已保存值。',
  keyStatusConfigured: '已配置',
  keyStatusMissing: '未配置',
  keyStatusUnavailable: '暂不可用',
  keyReadOnly: '当前凭据来源为只读。',
  keyUnavailable: 'DSH 凭据服务暂不可用。',
  typesafeSummary: '配置 TypeSafe 接口地址和 API Key。',
  layaSummary: '配置 Laya 接口地址和可选 API Key。',
  providerSenseNova: 'SenseNova',
  senseNovaSummary: '使用本机 SenseNova Decision 4B 处理文本、图片和视频决策，框选图片目标或定位视频事件。',
  senseNovaEndpointHint: '请先启动本机服务，再填写根地址，例如 http://127.0.0.1:18777。',
  senseNovaTimeoutHint: '单位为毫秒，默认 120,000；视频较长时可适当增加。',
  senseNovaInvalid: '请输入本机回环 HTTP 或 HTTPS 地址，不要附加路径。',
  chineseDecisionSummary: '接入自托管的 Chinese Decision 服务。',
  chineseDecisionEndpoint: '服务根地址',
  chineseDecisionEndpointHint: '填写服务根地址。DSH 使用该地址部署的模型，无需 API Key。',
  chineseDecisionTimeoutHint: '单位为毫秒，默认 10,000；较大模型或多题请求可以适当加长。',
  liquidSummary: '用 Liquid AI 做决策（含多选）、定位和文本字段提取。',
  liquidEndpoint: 'Liquid AI API 根地址',
  liquidEndpointHint: '根地址包含 /decisions；插件会自动拼接 /v1/systemone。',
  timeoutLiquidHint: '留空使用 Liquid AI 的 10,000 ms 默认值。',
  meragptSummary: '配置 meraGPT 服务和 API Key。',
  naceSummary: '配置 Nace.AI Drex 服务和 API Key。',
  typesafeEndpoint: 'TypeSafe API 根地址',
  typesafeEndpointHint: '插件会自动在地址后拼接 TypeSafe System One 接口路径。',
  layaEndpoint: 'Laya 服务根地址',
  layaEndpointHint: '填写提供 POST /v1/systemone 接口的 Laya 服务根地址。',
  meragptEndpoint: 'meraGPT API 根地址',
  meragptEndpointHint: '填写 meraGPT API 根地址；插件会自动拼接 POST /v1/systemone。',
  naceEndpoint: 'Nace API 根地址',
  naceEndpointHint: '填写 Nace API 根地址。决策使用 /v1/systemone，文本定位使用 /v1/locate，图片定位使用 /v1/box。',
  naceImageRetentionHint: 'Drex Max 决策请求超过 4 MiB 时，插件可能将部分图片作为临时文件上传。DSH 会在调用后尝试删除；Nace 默认保留上传文件 24 小时，备份最长可能需要 35 天清除。图片定位在请求中直接传图。',
  cloudflareSummary: '配置 Cloudflare API 地址、账号和 API Token。',
  cloudflareEndpoint: 'Cloudflare API 根地址',
  cloudflareEndpointHint: '填写 Cloudflare API v4 根地址。',
  cloudflareAccountId: 'Cloudflare 账号 ID',
  cloudflareAccountIdHint: '填写 32 位账号 ID；留空时使用环境变量 CLOUDFLARE_ACCOUNT_ID。',
  invalidEndpoint: '请输入完整的 HTTP 或 HTTPS 地址。',
  invalidAccountId: '请输入 32 位 Cloudflare 账号 ID，或留空以使用环境变量。',
  modelAuto: '按语言自动路由',
  modelEnglish: '英文模型',
  modelMultilingual: '多语言模型',
  modelTypedDecisions: '类型化决策模型',
  releaseLanguage: 'zh',
  releaseMigration: '迁移说明',
  releaseTitle: 'System1 · 更新内容',
  releaseEntry: '更新内容',
  releaseAdded: '新增',
  releaseImproved: '改进',
  releaseFixed: '修复',
  releaseClose: '关闭',
  releaseLink: '完整发布说明',
  releaseAcknowledge: '知道了',
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-system1': keyof typeof en
  }
}

type Copy = Translate<keyof typeof en>
type PageProps = PluginConfigViewProps & { t: Copy }
type BoundPageProps = PageProps & { ctx: Context }
type ConfigValues = Record<string, unknown>
type ProviderSettings = {
  id: BundledProviderId
  rowId: string
  label: keyof typeof en
  summary: keyof typeof en
  keyHint?: keyof typeof en
  endpointLabel?: keyof typeof en
  endpointHint?: keyof typeof en
  timeoutHint: keyof typeof en
  baseURL?: string
  localModels?: readonly LocalSystemOneModel[]
  note?: keyof typeof en
  accountId?: {
    path: 'accountId'
    label: keyof typeof en
    hint: keyof typeof en
  }
}

function localRuntime(
  id: BundledProviderId, label: keyof typeof en, baseURL: string, localModels: readonly LocalSystemOneModel[],
): ProviderSettings {
  return {
    id, rowId: `system1-${id}`, label, summary: 'runtimeSummary',
    baseURL, endpointLabel: 'runtimeEndpoint', endpointHint: 'runtimeEndpointHint',
    timeoutHint: 'timeoutGenericHint', localModels,
  }
}

const LAYA_MODEL_LABELS: Readonly<Record<string, keyof typeof en>> = {
  auto: 'modelAuto',
  english: 'modelEnglish',
  multilingual: 'modelMultilingual',
  'typed-decisions': 'modelTypedDecisions',
}

const PROVIDERS: ReadonlyArray<ProviderSettings> = [
  {
    id: 'typesafe',
    rowId: 'system1-typesafe',
    label: 'providerTypesafe',
    summary: 'typesafeSummary',
    keyHint: 'keyHint',
    endpointLabel: 'typesafeEndpoint',
    endpointHint: 'typesafeEndpointHint',
    timeoutHint: 'timeoutTypesafeHint',
    baseURL: 'https://api.typesafe.ai',
  },
  {
    id: 'laya',
    rowId: 'system1-laya',
    label: 'providerLaya',
    summary: 'layaSummary',
    keyHint: 'layaKeyHint',
    endpointLabel: 'layaEndpoint',
    endpointHint: 'layaEndpointHint',
    timeoutHint: 'timeoutLayaHint',
    baseURL: 'http://127.0.0.1:8000',
  },
  {
    id: 'sensenova',
    rowId: 'system1-sensenova',
    label: 'providerSenseNova',
    summary: 'senseNovaSummary',
    endpointLabel: 'chineseDecisionEndpoint',
    endpointHint: 'senseNovaEndpointHint',
    timeoutHint: 'senseNovaTimeoutHint',
    baseURL: SENSENOVA_BASE_URL,
  },
  {
    id: 'chinese-decision',
    rowId: 'system1-chinese-decision',
    label: 'providerChineseDecision',
    summary: 'chineseDecisionSummary',
    endpointLabel: 'chineseDecisionEndpoint',
    endpointHint: 'chineseDecisionEndpointHint',
    timeoutHint: 'chineseDecisionTimeoutHint',
    baseURL: CHINESE_DECISION_DEFAULT_BASE_URL,
  },
  {
    id: 'nace',
    rowId: 'system1-nace',
    label: 'providerNace',
    summary: 'naceSummary',
    keyHint: 'keyHint',
    endpointLabel: 'naceEndpoint',
    endpointHint: 'naceEndpointHint',
    timeoutHint: 'timeoutNaceHint',
    baseURL: 'https://console.nace.ai',
    note: 'naceImageRetentionHint',
  },
  {
    id: 'meragpt',
    rowId: 'system1-meragpt',
    label: 'providerMeraGpt',
    summary: 'meragptSummary',
    keyHint: 'keyHint',
    endpointLabel: 'meragptEndpoint',
    endpointHint: 'meragptEndpointHint',
    timeoutHint: 'timeoutMeraGptHint',
    baseURL: 'https://meragpt.com',
  },
  {
    id: 'liquid',
    rowId: 'system1-liquid',
    label: 'providerLiquid',
    summary: 'liquidSummary',
    keyHint: 'keyHint',
    endpointLabel: 'liquidEndpoint',
    endpointHint: 'liquidEndpointHint',
    timeoutHint: 'timeoutLiquidHint',
    baseURL: LIQUID_BASE_URL,
  },
  {
    id: 'cloudflare',
    rowId: 'system1-cloudflare',
    label: 'providerCloudflare',
    summary: 'cloudflareSummary',
    keyHint: 'keyHint',
    endpointLabel: 'cloudflareEndpoint',
    endpointHint: 'cloudflareEndpointHint',
    timeoutHint: 'timeoutCloudflareHint',
    baseURL: 'https://api.cloudflare.com/client/v4',
    accountId: {
      path: 'accountId',
      label: 'cloudflareAccountId',
      hint: 'cloudflareAccountIdHint',
    },
  },
  {
    id: 'gemini',
    rowId: 'system1-gemini',
    label: 'providerGemini',
    summary: 'geminiSummary',
    keyHint: 'keyHint',
    timeoutHint: 'timeoutGenericHint',
    note: 'geminiPrivacy',
  },
  {
    id: 'openrouter',
    rowId: 'system1-openrouter',
    label: 'providerOpenRouter',
    summary: 'openrouterSummary',
    keyHint: 'openrouterKeyHint',
    timeoutHint: 'timeoutGenericHint',
  },
  localRuntime('ollama', 'providerOllama', 'http://127.0.0.1:11434', VERIFIED_OLLAMA),
  ...VERIFIED_LLAMA_CPP.length ? [localRuntime('llama-cpp', 'providerLlamaCpp', 'http://127.0.0.1:8080', VERIFIED_LLAMA_CPP)] : [],
  localRuntime('omai', 'providerOmAI', 'http://127.0.0.1:8000', SUPPORTED_OMAI),
  localRuntime('hindsight', 'providerHindsight', HINDSIGHT_LOCAL_BASE_URL, VERIFIED_HINDSIGHT),
  localRuntime('local-systemone', 'providerLocalSystemOne', '', ['compatible', ...VERIFIED_LEMONDECIDER]),
]

export const inject = ['slots', 'locale']

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-system1 client copy')
  const releaseNotesLogger = ctx.logger('dsh-system1 release notes')
  const reportReleaseNoteIssue = (message: string) => releaseNotesLogger.warn(message)
  ctx.effect(
    () =>
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register(
          { name: 'shell.overlay', id: 'dsh-system1.release-notes', locale: NS },
          (props: { t: Copy }) => h(ReleaseNotesOverlay, {
            ...props,
            log: reportReleaseNoteIssue,
          }),
        ),
      ),
    'dsh-system1 release notes overlay',
  )

  ctx.inject(['remote', 'remote.credentials', 'configForms'], registerSettingsPages)
}

function registerSettingsPages(ctx: Context): void {
  ctx.effect(
    async () => await ctx.remote.$mount(settingsRemote),
    'dsh-system1 settings directory Remote',
  )
  ctx.effect(
    () =>
      ctx.slots.inject('plugins.bundle.config', () =>
        ctx.slots.register(
          { name: 'plugins.bundle.config', key: PACKAGE, locale: NS },
          (props: PageProps) => h(BundleSettingsPage, { ...props, ctx }),
        ),
      ),
    'dsh-system1 bundle settings page',
  )
  for (const provider of PROVIDERS) {
    ctx.effect(
      () =>
        ctx.slots.inject('plugins.row.config', () =>
          ctx.slots.register(
            { name: 'plugins.row.config', key: `${PACKAGE}#${provider.rowId}`, locale: NS },
            (props: PageProps) => h(ProviderSettingsPage, { ...props, ctx, provider }),
          ),
        ),
      `dsh-system1 ${provider.id} settings page`,
    )
  }
}

type FieldStates = Record<string, SettingsFieldState>
type FormView = { shell: SettingsFormShell; fields: FieldStates }
type FormStore = {
  getSnapshot(): FormView
  subscribe(listener: () => void): () => void
}

/** One native SettingsFormModel per page: staged edits, override tags, resets and a single save. */
function useSettingsForm(
  scope: SettingsFormScope<ConfigValues>,
  specs: SettingsFieldSpec[],
  secrets: SettingsSecretSpec[] = [],
) {
  const baseOf = useCallback(
    (field: string) => objectValue(scope.getSnapshot().base)[field],
    [scope],
  )
  const model = useMemo(
    () => new SettingsFormModel(scope, specs, secrets),
    [scope, specs, secrets],
  )
  useEffect(() => () => model.dispose(), [model])
  const store = useMemo(() => model.bind((): FormView => ({
    shell: model.shell(),
    fields: Object.fromEntries([
      ...specs.map((spec) => {
        const state = model.field(spec.field)
        return [spec.field, {
          ...state,
          overridden: overriddenAgainstDefault(state, spec, baseOf(spec.field)),
        }]
      }),
      ...secrets.map(({ field }) => [field, model.field(field)]),
    ]),
  })) as unknown as FormStore, [model, specs, secrets, baseOf])
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store])
  const getSnapshot = useCallback(() => store.getSnapshot(), [store])
  const view = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const actions = useMemo(() => model.actions(), [model])
  return { view, actions }
}

function useConfigScope(ctx: Context, entryId: string) {
  const scope = useMemo(() => ctx.configForms.get<ConfigValues>(entryId), [ctx, entryId])
  const subscribe = useCallback((listener: () => void) => scope.subscribe(listener), [scope])
  const getStatus = useCallback(() => scope.getSnapshot().status, [scope])
  const status = useSyncExternalStore(subscribe, getStatus, getStatus)
  return { scope: scope as unknown as SettingsFormScope<ConfigValues>, status }
}

const defaultModelSpec: SettingsFieldSpec = {
  field: 'defaultModel',
  format: (value) => {
    const row = objectValue(value)
    return typeof row.provider === 'string' && typeof row.model === 'string'
      ? JSON.stringify({ provider: row.provider, model: row.model })
      : ''
  },
  parse: (text) => {
    if (text === '') return { kind: 'clear' }
    const row = parseModelRow(text)
    return row ? { kind: 'set', value: row } : undefined
  },
}

const fallbackModelsSpec: SettingsFieldSpec = {
  field: 'fallbackModels',
  format: (value) => JSON.stringify(readFallbackModels(value)),
  parse: (text) => {
    const rows = readFallbackModels(parseJson(text))
    if (!fallbackModelsValid(rows)) return undefined
    return {
      kind: 'set',
      value: rows.map(({ provider, model }) => ({ provider: provider.trim(), model: model.trim() })),
    }
  },
}

const timeoutSpec: SettingsFieldSpec = {
  field: 'timeoutMs',
  format: (value) => typeof value === 'number' ? String(value) : '',
  parse: (text) => {
    const trimmed = text.trim()
    if (trimmed === '') return { kind: 'clear' }
    const parsed = Number(trimmed)
    return Number.isInteger(parsed) && parsed >= 1 && parsed <= 2147483647
      ? { kind: 'set', value: parsed }
      : undefined
  },
}

const BUNDLE_SPECS: SettingsFieldSpec[] = [defaultModelSpec, fallbackModelsSpec, {
  field: 'enabled',
  format: (value) => typeof value === 'boolean' ? String(value) : '',
  parse: (text) => text === 'true' || text === 'false' ? { kind: 'set', value: text === 'true' } : undefined,
}]
const OPERATION_SPECS: SettingsFieldSpec[] = [...BUNDLE_SPECS, {
  field: 'agentEnabled',
  format: (value) => value === true ? 'true' : 'false',
  parse: (text) => text === 'true' || text === 'false' ? { kind: 'set', value: text === 'true' } : undefined,
}]
const NO_SECRETS: SettingsSecretSpec[] = []
const settingsPageStyle = { display: 'flex', flexDirection: 'column', gap: 16 }

const GITHUB_ISSUE_URLS = {
  bug: 'https://github.com/exoticknight/dsh-system1/issues/new?template=bug_report.yml',
  provider: 'https://github.com/exoticknight/dsh-system1/issues/new?template=provider_request.yml',
  model: 'https://github.com/exoticknight/dsh-system1/issues/new?template=model_request.yml',
} as const

type IssueLinkKind = keyof typeof GITHUB_ISSUE_URLS
const issueLinkLabels: Readonly<Record<IssueLinkKind, keyof typeof en>> = {
  bug: 'reportIssue',
  provider: 'requestProvider',
  model: 'requestModel',
}

function BundleSettingsPage(props: BoundPageProps) {
  const { t } = props
  const { scope, status } = useConfigScope(props.ctx, 'system1')
  if (props.view === 'summary') return h('p', null, t('coreSummary'))
  return h('div', { style: settingsPageStyle },
    h('div', null,
    h(Button, {
      variant: 'ghost',
      size: 'sm',
      icon: h(IconInfoOutlineRegular, { size: 14 }),
      onClick: requestManualReleaseNotes,
    }, t('releaseEntry'))),
    h('div', { style: settingsPageStyle },
      settingsState(t, status) ?? h(CatalogSettings, { t, ctx: props.ctx, scope }),
      h(IssueLinks, { t, kinds: ['bug', 'provider', 'model'], prompt: 'feedbackPrompt' })))
}

type CatalogView = { status: 'loading' | 'unavailable' | 'ready'; catalog?: SettingsCatalog }

function useCatalog(ctx: Context) {
  const [view, setView] = useState<CatalogView>({ status: 'loading' })
  useEffect(() => {
    const fiber = ctx.inject(['remote.system1Settings'], (remoteCtx) => {
      let timer: ReturnType<typeof setTimeout> | undefined
      let disposed = false
      let stop: (() => Promise<void>) | undefined
      setView({ status: 'loading' })
      const connect = async () => {
        try {
          const stream = remoteCtx.remote.$stream<SettingsCatalog>({
            name: 'System1 settings directory',
            open: (signal: AbortSignal) => remoteCtx.remote.system1Settings.watch(signal),
            ended: () => new Error('System1 settings directory closed'),
            carrierFailed: () => { if (!disposed) setView((view) => ({ ...view, status: 'unavailable' })) },
          })
          stop = () => stream.dispose()
          for await (const item of stream) {
            const catalog = projectCatalog(item.value)
            item.accept()
            if (!disposed) setView({ status: 'ready', catalog })
          }
        } catch {
          // A service reload can withdraw the endpoint before the new instance
          // publishes its catalog. Keep the error visible while reattaching.
        } finally {
          if (!disposed) {
            setView((view) => ({ ...view, status: 'unavailable' }))
            timer = setTimeout(() => { void connect() }, 2000)
          }
        }
      }
      void connect()
      return () => {
        disposed = true
        clearTimeout(timer)
        void stop?.()
      }
    })
    return () => { void fiber.dispose() }
  }, [ctx])
  return view
}

function providerLabel(t: Copy, id: string) {
  const provider = PROVIDERS.find((item) => item.id === id)
  return provider ? t(provider.label) : id
}

function modelLabel(t: Copy, provider: string, id: string) {
  if (provider === 'openrouter') {
    if (id === OPENROUTER_STANDARD_IMAGE_PRESET) return t('openrouterStandardImage')
    if (id === OPENROUTER_FREE_MODEL) return t('openrouterText')
    if (id === OPENROUTER_FLASH_FREE_MODEL) return 'Perplexity Decider Flash v1.3'
    if (id === OPENROUTER_ANT_FREE_MODEL) return 'Ant Digital LingDT Decision Fast 1.0'
  }
  if (provider === 'sensenova' && id === 'SenseNova-Decision') return 'SenseNova Decision 4B'
  if (id === CHINESE_DECISION_DESKTOP_MODEL) return t('providerChineseDecision')
  const key = provider === 'laya' && Object.hasOwn(LAYA_MODEL_LABELS, id) ? LAYA_MODEL_LABELS[id] : undefined
  return key ? `${t(key)} (${id})` : id
}

function operationTitle(ctx: Context, entry: OperationCatalogEntry) {
  return localized(ctx, entry.title, Object.entries(entry.translations ?? {}).map(([locale, copy]) => [locale, copy.title]))
}

function operationDescription(ctx: Context, entry: OperationCatalogEntry) {
  return localized(ctx, entry.description ?? '', Object.entries(entry.translations ?? {}).flatMap(([locale, copy]) =>
    copy.description ? [[locale, copy.description]] : []))
}

function inputLabel(ctx: Context, input: OperationCatalogEntry['inputKinds'][number]) {
  return localized(ctx, input.title, Object.entries(input.translations ?? {}))
}

function inputLabels(ctx: Context, entry: OperationCatalogEntry, inputs: readonly string[]) {
  return inputs.map((id) => {
    const kind = entry.inputKinds.find((input) => input.id === id)
    return kind ? inputLabel(ctx, kind) : id
  }).join(', ')
}

function modelTags(t: Copy, provider: string, model?: string): string[] {
  return [
    t(isLocalProvider(provider) ? 'deploymentLocal' : 'deploymentHosted'),
    ...(provider === 'openrouter' ? [t('freeRoute')] : []),
    ...(provider === 'omai' && COMPATIBLE_OMAI.some((id) => id === model) ? [t('protocolCompatible')] : []),
  ]
}

function tagList(labels: readonly string[], key?: string) {
  return h('div', { key, style: modelUsageStyle },
    ...[...new Set(labels)].map((label) => h(Tag, { key: label, tone: 'neutral' }, label)))
}

function localized(ctx: Context, en: string, entries: readonly [string, string][]) {
  const translations = Object.fromEntries(entries.map(([locale, copy]) => [locale.toLowerCase(), copy]))
  // DSH's built-in Simplified Chinese id is "zh", not the BCP 47 "zh-CN".
  return ctx.locale.resolveText({ zh: translations['zh-cn'], ...translations, en })
}

function CatalogSettings(props: { t: Copy; ctx: Context; scope: SettingsFormScope<ConfigValues> }) {
  const { t, ctx, scope } = props
  const view = useCatalog(ctx)
  const [operation, setOperation] = useState('decide')
  const tabsId = useId()
  const operationsHeading = useId()
  if (!view.catalog) return h('p', { role: 'status', style: settingsHintStyle },
    t(view.status === 'loading' ? 'loading' : 'directoryUnavailable'))
  const entries = view.catalog.operations
  const providerKinds = new Map(view.catalog.providerComponents?.map(({ providerId, rowId, moduleName }) =>
    [providerId, bundledProviderId(rowId, moduleName)] as const))
  return h('div', { style: settingsPageStyle },
    view.status !== 'ready' && h('p', { role: 'status', style: settingsHintStyle }, t('directoryUnavailable')),
    h('section', { style: settingsPageStyle, 'aria-labelledby': operationsHeading },
      h('h3', { id: operationsHeading, style: directoryTitleStyle }, t('operationDirectory')),
      h(OperationDirectory, {
        t, ctx, scope, entries, id: tabsId, operation, onChange: setOperation, directoryReady: view.status === 'ready',
        providerKinds,
      })))
}

function OperationDirectory(props: {
  t: Copy; ctx: Context; scope: SettingsFormScope<ConfigValues>; entries: readonly OperationCatalogEntry[];
  id: string; operation: string; onChange: (value: string) => void; directoryReady: boolean;
  providerKinds: ReadonlyMap<string, BundledProviderId | undefined>
}) {
  const { t, ctx, scope, entries, id, operation, onChange, directoryReady } = props
  const items = entries.map((entry) => ({
    value: entry.id, label: operationTitle(ctx, entry),
    render: () => h(OperationSettings, {
      key: `${entry.id}:${entry.version}`, t, ctx, scope, entry, directoryReady, providerKinds: props.providerKinds,
      locate: entries.find(item => item.id === 'locate'),
    }),
  }))
  return h(SettingsTabs, { id, label: t('operationDirectory'), items, value: operation, onChange })
}

interface SettingsTab {
  value: string
  label: string
  render: () => ReactNode
}

function tabDomId(prefix: string, value: string) {
  return `${prefix}-tab-${encodeURIComponent(value)}`
}

/** Keep visited panels mounted so tab navigation does not discard form drafts. */
function SettingsTabs(props: {
  id: string; label: string; items: readonly SettingsTab[];
  value: string; onChange: (value: string) => void;
}) {
  const { id, label, items, value, onChange } = props
  const selected = items.find((item) => item.value === value)?.value ?? items[0]?.value
  const visited = useRef(new Set<string>())
  useEffect(() => { if (selected) visited.current.add(selected) }, [selected])
  const [first, ...rest] = items.map(({ value, label }) => ({
    value, label, id: tabDomId(id, value), panelId: `${tabDomId(id, value)}-panel`,
  }))
  if (!selected || !first) return null
  const minTabWidth = Math.max(...items.map(({ label }) => label.length * 7 + 28), 72)
  return h('div', { style: settingsPageStyle },
    h('div', { style: scrollTabsStyle },
      h('div', { style: { minWidth: minTabWidth * items.length } },
        h(SegmentedTabs<string>, { label, value: selected, onChange, items: [first, ...rest] }))),
    ...items.map(({ value, render }) => {
      const tabId = tabDomId(id, value)
      return h('section', {
        key: value, id: `${tabId}-panel`, role: 'tabpanel', 'aria-labelledby': tabId, hidden: selected !== value,
      }, selected === value || visited.current.has(value) ? render() : null)
    }))
}

function ProviderModelList(props: {
  t: Copy; ctx: Context; instanceId: string | undefined; provider: ProviderSettings; view: CatalogView;
}) {
  const { t, ctx, instanceId, provider, view } = props
  const heading = useId()
  const models = instanceId ? providerModels(view.catalog?.operations ?? [], instanceId) : undefined
  return h('section', { style: settingsPageStyle, 'aria-labelledby': heading },
    h('h4', { id: heading, style: directoryTitleStyle }, t('providerModels')),
    view.status !== 'ready' && h('p', { role: 'status', style: settingsHintStyle },
      t(view.status === 'loading' ? 'loading' : 'directoryUnavailable')),
    view.status === 'ready' && !models?.size && h('p', { style: settingsHintStyle },
      t(instanceId ? 'providerModelsUnavailable' : 'providerInstanceUnavailable')),
    ...[...models ?? []].map(([id, usage]) => {
      const labels = usage.flatMap(({ entry, positions }) => {
        const operation = operationTitle(ctx, entry)
        return positions.map((position) => h(Tag, {
          key: `${entry.id}:${position.kind === 'primary' ? 0 : position.index}`, tone: 'neutral',
        }, position.kind === 'primary' ? t('modelRoutePrimary', { operation })
          : t('modelRouteFallback', { operation, index: position.index })))
      })
      return h('section', { key: id, style: directoryCardStyle },
        h('h5', { style: sectionTitleStyle }, id ? modelLabel(t, provider.id, id) : t('chooseDeployment')),
        h('div', { 'aria-label': t('declaredSupport') },
          tagList([
            ...modelTags(t, provider.id, id),
            ...usage.flatMap(({ entry, inputs }) => inputs.map((input) => inputLabels(ctx, entry, [input]))),
          ])),
        labels.length ? h('div', { style: modelUsageStyle }, ...labels)
          : h('p', { style: settingsHintStyle }, t('unusedModel')))
    }))
}

function IssueLinks(props: {
  t: Copy
  kinds: ReadonlyArray<IssueLinkKind>
  prompt: 'feedbackPrompt' | 'providerFeedbackPrompt'
}) {
  return h('div', { style: issueLinksSectionStyle },
    h('p', { style: settingsHintStyle }, props.t(props.prompt)),
    h('nav', { 'aria-label': props.t(props.prompt), style: issueLinksStyle },
      ...props.kinds.map((kind) => h('a', {
        key: kind,
        href: GITHUB_ISSUE_URLS[kind],
        target: '_blank',
        rel: 'noopener noreferrer',
        style: issueLinkStyle,
      }, props.t(issueLinkLabels[kind]), h('span', { 'aria-hidden': true }, ' ↗')))))
}

function OperationSettings(props: {
  t: Copy; ctx: Context; entry: OperationCatalogEntry; scope: SettingsFormScope<ConfigValues>
  locate: OperationCatalogEntry | undefined
  directoryReady: boolean
  providerKinds: ReadonlyMap<string, BundledProviderId | undefined>
}) {
  const { t, ctx, entry } = props
  const prefix = useId()
  const decide = entry.id === 'decide'
  const [filters, setFilters] = useState<ModelFilter[]>([])
  const options = filterModelOptions(entry, props.providerKinds, filters, props.locate)
  const filterChoices: [ModelFilter, string][] = []
  if (decide) filterChoices.push(['free', t('freeRoute')], ['local', t('filterLocal')], ['multi_choice', t('filterMulti')])
  for (const input of entry.inputKinds) {
    if (!decide || input.id !== 'text') filterChoices.push([`input:${input.id}`, inputLabel(ctx, input)])
  }
  if (decide && props.locate) filterChoices.push(['locate', t('filterLocate')])
  const scope = useMemo(() => routeScope(props.scope, entry.id, entry.version), [props.scope, entry.id, entry.version])
  const { view, actions } = useSettingsForm(scope, decide || !entry.tool ? BUNDLE_SPECS : OPERATION_SPECS, NO_SECRETS)
  const disabled = !props.directoryReady || !view.shell.writable || view.shell.saving
  const enabled = view.fields.enabled?.text === 'true'
  const defaultField = view.fields.defaultModel!
  const defaultRow = readFallbackModels([parseJson(defaultField.text)])[0]!
  const fallbackField = view.fields.fallbackModels!
  const fallbacks = readFallbackModels(parseJson(fallbackField.text))
  const editFallbacks = (rows: FallbackModelDraft[]) =>
    actions.edit('fallbackModels', JSON.stringify(rows))
  const agentEnabled = view.fields.agentEnabled?.text === 'true'
  const primaryAvailable = !!describeCandidate(entry, defaultRow)
  const savedPrimaryAvailable = entry.route.compatible && entry.route.defaultModel &&
    !!describeCandidate(entry, entry.route.defaultModel)
  const changedPrimary = defaultRow.provider !== (entry.route.defaultModel?.provider ?? '') ||
    defaultRow.model !== (entry.route.defaultModel?.model ?? '')
  const missingPrimary = enabled && agentEnabled && !primaryAvailable && (
    !entry.route.agentEnabled || changedPrimary || !entry.route.compatible
  )
  const configuredProviders = new Set([defaultRow, ...fallbacks].map(({ provider }) => provider).filter(Boolean))
  const description = operationDescription(ctx, entry)
  const title = operationTitle(ctx, entry)
  const enableLabel = t('featureEnable', { operation: title })

  return h('div', { style: settingsPageStyle },
    h('header', { style: catalogHeadingStyle },
      h('h3', { style: sectionTitleStyle }, title),
      description && h('p', { style: settingsHintStyle }, description)),
    !entry.route.compatible && h('p', { role: 'note', style: warningStyle }, t('routeVersionMismatch')),
    h(SettingsForm, {
    labels: settingsFormLabels(t),
    state: missingPrimary || !props.directoryReady ? { ...view.shell, invalid: true } : view.shell,
    onSave: actions.save,
    onDiscard: actions.discard,
    children: [
      h('section', { key: 'enable', style: featureSwitchCardStyle },
        h('div', { style: catalogHeadingStyle },
          h('h4', { style: sectionTitleStyle }, enableLabel),
          h('p', { style: settingsHintStyle }, t('featureSwitchHelp')),
          !enabled && h('p', { style: warningStyle }, t('featureOff'))),
        h(Switch, {
          checked: enabled, label: enableLabel, disabled,
          onChange: (checked: boolean) => actions.edit('enabled', String(checked)),
        })),
      (decide || entry.id === 'locate') && h('section', { key: 'filters', style: { ...catalogHeadingStyle, marginBlockStart: 16 }, 'aria-label': t('filterModels') },
        h('div', { style: { ...modelUsageStyle, alignItems: 'center' } },
          h('span', { style: { ...fieldLabelStyle, flex: 'none', marginInlineEnd: 4 } }, t('filterModels')),
          ...filterChoices.map(([id, label]) => {
            const active = filters.includes(id)
            return h('button', {
              key: id, type: 'button', 'aria-pressed': active,
              style: {
                ...filterButtonStyle,
                ...(active ? { background: 'var(--dsw-alias-label-primary)', color: 'var(--dsw-alias-bg-module-platform)' } : {}),
              },
              onClick: () => setFilters(previous => active ? previous.filter(item => item !== id) : [...previous, id]),
            }, label)
          }),
          filters.length > 0 && h('button', { type: 'button', style: textLinkStyle, onClick: () => setFilters([]) }, t('clearFilters'))),
        filters.length > 0 && h('p', { role: 'status', style: settingsHintStyle },
          options.length ? t('matches', { providers: options.length,
            models: options.reduce((n, p) => n + (p.models.kind === 'fixed' ? p.models.models.length : 1), 0) })
            : filters.includes('free') && !entry.providers.some(p => props.providerKinds.get(p.id) === 'openrouter')
              ? t('noFreeProvider') : t('noMatches'))),
      h(SelectField, {
        key: 'default',
        id: `${prefix}-default-model`,
        label: t('model'),
        hint: t(decide ? 'defaultHint' : 'operationDefaultHint'),
        overridden: defaultField.overridden,
        invalid: defaultField.invalid,
        invalidLabel: t('required'),
        disabled,
        t,
        onReset: () => actions.resetField('defaultModel'),
      }, h('div', { style: modelPairStyle },
        modelSelectors(t, ctx, entry, options, props.providerKinds, `${prefix}-default`, 'model', defaultRow, disabled, defaultField.invalid,
          (row) => actions.edit('defaultModel', JSON.stringify(row)))),
        !decide && defaultField.text && h('button', {
          type: 'button', style: textLinkStyle, disabled,
          onClick: () => actions.edit('defaultModel', ''),
        }, t('clearModel'))),
      h(SelectField, {
        key: 'fallbacks',
        id: `${prefix}-fallback-models`,
        label: t('fallbackModels'),
        hint: t('fallbackHint'),
        overridden: fallbackField.overridden,
        invalid: fallbackField.invalid,
        invalidLabel: t('fallbackRequired'),
        disabled,
        t,
        onReset: () => actions.resetField('fallbackModels'),
      },
      fallbacks.map((row, index) => h('div', { key: index, style: fallbackRowStyle },
        h('div', { style: modelPairStyle },
          modelSelectors(t, ctx, entry, options, props.providerKinds, `${prefix}-fallback-${index}`, 'fallbackModel', row, disabled, fallbackField.invalid,
            (next) => editFallbacks(updateFallbackModel(fallbacks, index, next)))),
        h(Button, {
          variant: 'ghost', size: 'sm', icon: h(IconChevronUpOutlineRegular, { size: 13 }),
          disabled: disabled || index === 0,
          'aria-label': `${t('fallbackUp')} ${index + 1}`, title: t('fallbackUp'),
          onClick: () => editFallbacks(moveFallbackModel(fallbacks, index, -1)),
        }),
        h(Button, {
          variant: 'ghost', size: 'sm', icon: h(IconChevronDownOutlineRegular, { size: 13 }),
          disabled: disabled || index === fallbacks.length - 1,
          'aria-label': `${t('fallbackDown')} ${index + 1}`, title: t('fallbackDown'),
          onClick: () => editFallbacks(moveFallbackModel(fallbacks, index, 1)),
        }),
        h(Button, {
          variant: 'ghost', size: 'sm', icon: h(IconTrashOutlineRegular, { size: 13 }),
          disabled,
          'aria-label': `${t('fallbackRemove')} ${index + 1}`, title: t('fallbackRemove'),
          onClick: () => editFallbacks(removeFallbackModel(fallbacks, index)),
        }))),
      h('div', null, h(Button, {
        variant: 'outline', size: 'sm', icon: h(IconPlusOutlineRegular, { size: 13 }),
        disabled: disabled || options.length === 0,
        onClick: () => editFallbacks(addFallbackModel(fallbacks, { provider: '', model: '' })),
      }, t('fallbackAdd')))),
      entry.providers.length === 0 && h('p', { key: 'no-providers', style: settingsHintStyle }, t('noProviders')),
      configuredProviders.size > 1 && h('p', { key: 'transfer-warning', style: warningStyle }, t('crossProviderWarning')),
      !decide && h('section', { key: 'preview', style: routeCardStyle, 'aria-label': t('routePreview') },
        h('h4', { style: sectionTitleStyle }, t('routePreview')),
        h('dl', { style: previewStyle }, ...previewRoute(entry, [defaultRow, ...fallbacks]).flatMap(({ input, candidates }) => [
          h('dt', { key: `${input.id}-label`, style: previewLabelStyle }, inputLabel(ctx, input)),
          h('dd', { key: `${input.id}-route`, style: previewValueStyle },
            candidates.length === 0 ? t('emptyRoute') : candidates.map(({ provider, model }) =>
              `${providerLabel(t, provider)} / ${modelLabel(t, provider, model)}`).join(' → ')),
        ]))),
      entry.tool && h('section', { key: 'agent', style: routeCardStyle },
        h('div', { style: fieldHeadStyle },
          h('h4', { style: { ...sectionTitleStyle, ...fieldLabelStyle } }, t('agentTool')),
          h(Tag, { tone: 'neutral' },
            t(!entry.route.agentEnabled ? 'agentToolDisabled' : !entry.route.enabled ? 'agentToolFeatureOff'
              : entry.agentAvailable ? 'agentToolEnabled'
              : savedPrimaryAvailable ? 'agentToolUnmounted' : 'agentToolUnavailable'))),
        decide
          ? h('p', { style: settingsHintStyle }, t('agentToolLegacy'))
          : h('label', { style: checkboxStyle },
            h('input', {
              type: 'checkbox', checked: agentEnabled,
              disabled: disabled || (!agentEnabled && !primaryAvailable),
              onChange: (event) => actions.edit('agentEnabled', String(event.currentTarget.checked)),
            }), entry.tool.name),
        !decide && !primaryAvailable && h('p', { style: missingPrimary ? warningStyle : settingsHintStyle }, t('agentToolNeedsPrimary'))),
    ],
  }))
}

function modelSelectors(
  t: Copy,
  ctx: Context,
  entry: OperationCatalogEntry,
  options: OperationCatalogEntry['providers'],
  providerKinds: ReadonlyMap<string, BundledProviderId | undefined>,
  idPrefix: string,
  modelField: 'model' | 'fallbackModel',
  row: FallbackModelDraft,
  disabled: boolean,
  invalid: boolean,
  onChange: (row: FallbackModelDraft) => void,
) {
  const info = entry.providers.find((candidate) => candidate.id === row.provider)
  const filtered = options !== entry.providers
  const available = options.find(candidate => candidate.id === row.provider)
  const kindOf = (id: string) => providerKinds.get(id) ?? (Object.hasOwn(bundledProviderModules, id) ? id as BundledProviderId : undefined)
  const kind = kindOf(row.provider)
  const supported = describeCandidate(entry, row)?.inputs
  const models = available?.models.kind === 'fixed' ? available.models.models : []
  const outside = filtered && !!row.provider && (!available ||
    (available.models.kind === 'fixed' && !!row.model && !models.some(m => m.id === row.model || m.aliases?.includes(row.model))))
  const providerOptions = [
    ...(!filtered && !info && row.provider
      ? [{ id: row.provider, label: `${t('providerUnknown')}: ${row.provider}` }]
      : []),
    ...options.map(({ id }) => ({ id, label: providerLabel(t, id), icon: providerIcon(kindOf(id)) })),
  ]
  const legacyChineseRoute = models.some(({ id, aliases }) =>
    id === CHINESE_DECISION_DESKTOP_MODEL && aliases?.includes(row.model))
  const selectedModel = legacyChineseRoute ? CHINESE_DECISION_DESKTOP_MODEL : row.model
  const modelOptions = [
    ...(!filtered && selectedModel && !models.some(({ id }) => id === selectedModel)
      ? [{ id: selectedModel, label: supported ? selectedModel : `${selectedModel} · ${t('unavailableModel')}` }]
      : []),
    ...models.map(({ id, inputs }) => ({
      id, label: modelLabel(t, kind ?? row.provider, id), icon: providerIcon(kind),
      tags: [...(kind ? modelTags(t, kind, id) : []), ...inputs.map(input => inputLabels(ctx, entry, [input]))],
    })),
  ]
  return [
    h(Dropdown, {
      key: 'provider',
      id: `${idPrefix}-provider`,
      label: t('provider'),
      value: row.provider,
      placeholder: row.provider ? providerLabel(t, row.provider) : t('fallbackChooseService'),
      options: providerOptions,
      disabled: disabled || providerOptions.length === 0,
      invalid,
      onChange: (provider: string) => {
        const next = options.find((candidate) => candidate.id === provider)?.models
        onChange({ provider, model: next?.kind === 'fixed' ? next.models[0]?.id ?? '' : '' })
      },
    }),
    info?.models.kind === 'deployment' ? h('input', {
      key: 'model',
      id: `${idPrefix}-model`,
      type: 'text',
      style: deploymentInputStyle,
      autoComplete: 'off',
      'aria-label': t('chooseDeployment'),
      'aria-invalid': invalid || undefined,
      placeholder: t('chooseDeployment'),
      value: row.model,
      disabled,
      onChange: (event: ChangeEvent<HTMLInputElement>) => onChange({ ...row, model: event.currentTarget.value }),
    }) : h(Dropdown, {
      key: 'model',
      id: `${idPrefix}-model`,
      label: t(modelField),
      value: selectedModel,
      placeholder: selectedModel ? modelLabel(t, kind ?? row.provider, selectedModel) : t('fallbackChooseModel'),
      options: modelOptions,
      disabled: disabled || !info || modelOptions.length === 0,
      invalid,
      onChange: (model: string) => onChange({ ...row, model }),
    }),
    outside && h('p', { key: 'outside', style: modelSupportStyle }, t('filteredRoute')),
    !!supported?.length && h('div', { key: 'supported', style: modelSupportStyle, 'aria-label': t('declaredSupport') },
      tagList([
        ...(kind ? modelTags(t, kind, selectedModel) : []),
        ...supported.map((input) => inputLabels(ctx, entry, [input])),
      ])),
  ]
}

/**
 * DSH's settings dropdown: a trigger button opening the primitives Menu with the current choice
 * selected, as the plugin inventory's preset switcher does. Trigger styles copy that switcher.
 */
declare const __DSH_SYSTEM1_PROVIDER_ICONS__: Readonly<Record<string, string>>

function providerIcon(kind: BundledProviderId | undefined) {
  if (!kind) return undefined
  const entry = bundledProviderModules[kind].replace('dsh-system1/', './') + '/icon'
  return h('img', { alt: '', src: __DSH_SYSTEM1_PROVIDER_ICONS__[entry], width: 16, height: 16,
    style: { objectFit: 'contain', flexShrink: 0 } })
}

function Dropdown(props: {
  id: string
  label: string
  value: string
  placeholder: string
  options: ReadonlyArray<{ id: string; label: string; icon?: ReactNode; tags?: readonly string[] }>
  disabled: boolean
  invalid: boolean
  onChange: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const current = props.options.find((option) => option.id === props.value)
  return h(Menu, {
    open,
    onClose: () => setOpen(false),
    items: props.options.map(({ id, icon, label, tags }) => ({
      id, icon, label: tags?.length ? h('span', { style: { display: 'grid', gap: 3, whiteSpace: 'normal' } },
        h('span', { style: { overflowWrap: 'anywhere' } }, label),
        h('span', { style: { ...modelUsageStyle, gap: 4 } },
          ...tags.map(tag => h(Tag, { key: tag, tone: 'neutral' }, tag)))) : label,
    })),
    ...(current ? { selectedId: current.id } : {}),
    onSelect: (id: string) => {
      setOpen(false)
      if (id !== props.value) props.onChange(id)
    },
    align: 'start',
    portal: true,
    anchor: h('button', {
      id: props.id,
      type: 'button',
      'aria-label': props.label,
      'aria-description': current?.label,
      'aria-haspopup': 'menu',
      'aria-expanded': open,
      ...(props.invalid ? { 'aria-invalid': true } : {}),
      disabled: props.disabled,
      style: {
        ...dropdownTriggerStyle,
        ...(props.invalid ? dropdownInvalidStyle : {}),
        ...(props.disabled ? dropdownDisabledStyle : {}),
      },
      onClick: () => setOpen((value) => !value),
    },
    current?.icon,
    h('span', { style: { ...dropdownLabelStyle, flex: 1, textAlign: 'start' } }, current?.label ?? props.placeholder),
    h(IconChevronDownOutlineRegular, { size: 12 })),
  })
}

/**
 * The native SettingsValueField layout (label, override tag with reset, hint or invalid message)
 * around select controls, which the primitives do not provide. Styles copy fields.module.css.
 */
function SelectField(props: {
  id: string
  label: string
  hint: string
  overridden: boolean
  invalid: boolean
  invalidLabel: string
  disabled: boolean
  t: Copy
  onReset: () => void
  children?: ReactNode
}) {
  return h('div', { role: 'group', 'aria-labelledby': `${props.id}-label`, style: fieldStyle },
    h('div', { style: fieldHeadStyle },
      h('span', { id: `${props.id}-label`, style: fieldLabelStyle }, props.label),
      props.overridden && h('span', { style: fieldBadgesStyle },
        h(Tag, { tone: 'neutral' }, props.t('overridden')),
        h('button', {
          type: 'button',
          style: fieldResetStyle,
          disabled: props.disabled,
          onClick: props.onReset,
        }, props.t('reset')))),
    h('div', { style: selectStackStyle }, props.children),
    h('p', { style: props.invalid ? fieldInvalidStyle : settingsHintStyle },
      props.invalid ? props.invalidLabel : props.hint),
  )
}

function ProviderSettingsPage(props: BoundPageProps & { provider: ProviderSettings }) {
  if (props.view === 'summary') return h('div', { style: catalogHeadingStyle },
    h('p', { style: settingsHintStyle }, props.t(props.provider.summary)),
    tagList(modelTags(props.t, props.provider.id)))
  return h(ProviderSettingsDetail, props)
}

function ProviderSettingsDetail(props: BoundPageProps & { provider: ProviderSettings }) {
  const { t, provider, ctx } = props
  const { scope, status } = useConfigScope(ctx, provider.rowId)
  const connectionHeading = useId()
  const view = useCatalog(ctx)
  const moduleName = bundledProviderModules[provider.id]
  const instance = providerComponent(view.catalog?.providerComponents, provider.rowId, moduleName)
  const keyRef = view.status === 'ready' ? instance?.keyRef : undefined
  const models = view.status === 'ready' && instance
    ? view.catalog?.operations.find(op => op.id === 'decide')?.providers.find(p => p.id === instance.providerId)?.models
    : undefined
  return h('div', { style: settingsPageStyle },
    h('section', { 'aria-labelledby': connectionHeading },
      h('h4', { id: connectionHeading, style: directoryTitleStyle }, t('connectionSettings')),
      instance && h('p', { style: settingsHintStyle }, t('providerInstanceId'), ': ', h('code', null, instance.providerId)),
      settingsState(t, status) ??
        h(ProviderSettingsForm, { key: keyRef ?? 'unavailable', t, provider, keyRef, scope, ctx, instance, models })),
    status === 'ready' && h(ProviderModelList, { t, ctx, instanceId: instance?.providerId, provider, view }),
    h(IssueLinks, { t, kinds: ['bug'], prompt: 'providerFeedbackPrompt' }))
}

function ProviderSettingsForm(props: {
  t: Copy
  instance: ProviderComponentBinding | undefined
  models: OperationCatalogEntry['providers'][number]['models'] | undefined
  provider: ProviderSettings
  keyRef: string | undefined
  scope: SettingsFormScope<ConfigValues>
  ctx: Context
}) {
  const { t, provider, ctx, keyRef } = props
  const [credential, setCredential] = useState({ available: keyRef !== undefined, configured: false, writable: true })
  const [credentialRevision, bumpCredentialRevision] = useState(0)
  const refresh = useCallback(async () => {
    if (keyRef === undefined) return
    try {
      const response = await ctx.remote.credentials.describe([keyRef])
      if (!response.ok) {
        setCredential((current) => ({ ...current, available: false }))
        return
      }
      const info = response.value[keyRef]
      setCredential({
        available: true,
        configured: info?.configured ?? false,
        writable: info?.writable ?? true,
      })
    } catch {
      setCredential((current) => ({ ...current, available: false }))
    }
  }, [ctx, keyRef])
  useEffect(() => {
    if (keyRef === undefined) return
    void refresh()
    return ctx.remote.$on('credentials/reference-updated', (ref: string) => {
      if (ref === keyRef) {
        bumpCredentialRevision(previous => previous + 1)
        void refresh()
      }
    })
  }, [ctx, keyRef, refresh])
  const specs = useMemo(
    () => [
      ...(provider.endpointLabel ? [provider.id === 'sensenova' ? senseNovaEndpointSpec : endpointSpec] : []),
      ...(provider.accountId ? [accountIdSpec] : []),
      ...(provider.localModels ? [
        connectionTextSpec('model', provider.localModels),
        connectionTextSpec('upstreamModel'),
        connectionSwitchSpec('allowRemote'),
      ] : []),
      timeoutSpec,
    ],
    [provider],
  )
  const secrets = useMemo((): SettingsSecretSpec[] => provider.keyHint ? [{
    field: 'apiKey',
    write: async (text) => {
      if (keyRef === undefined) return false
      const response = await ctx.remote.credentials.set(keyRef, text)
      await refresh()
      return response.ok
    },
  }] : NO_SECRETS, [provider, ctx, keyRef, refresh])
  const { view, actions } = useSettingsForm(props.scope, specs, secrets)
  const disabled = !view.shell.writable
  const accountId = provider.accountId
  const form = h(SettingsForm, {
    labels: settingsFormLabels(t),
    state: view.shell,
    onSave: actions.save,
    onDiscard: actions.discard,
    children: [
      provider.keyHint && h(SettingsSecretField, {
        key: 'key',
        id: `dsh-system1-${provider.id}-api-key`,
        label: t('key'),
        hint: !credential.available ? t('keyUnavailable')
          : !credential.writable ? t('keyReadOnly') : t(provider.keyHint),
        disabled: !credential.available || !credential.writable,
        text: view.fields.apiKey!.text,
        configured: credential.available && credential.configured,
        stateLabel: !credential.available ? t('keyStatusUnavailable')
          : credential.configured ? t('keyStatusConfigured') : t('keyStatusMissing'),
        onEdit: (text: string) => actions.edit('apiKey', text),
      }),
      provider.endpointLabel && h(SettingsValueField, {
        key: 'endpoint',
        id: `dsh-system1-${provider.id}-endpoint`,
        label: t(provider.endpointLabel),
        ...(provider.endpointHint ? { hint: t(provider.endpointHint) } : {}),
        overriddenLabel: t('overridden'),
        resetLabel: t('reset'),
        invalidLabel: t(provider.id === 'sensenova' ? 'senseNovaInvalid' : 'invalidEndpoint'),
        ...(provider.baseURL ? { placeholder: provider.baseURL } : {}),
        disabled,
        ...view.fields.baseURL!,
        onEdit: (text: string) => actions.edit('baseURL', text),
        onReset: () => actions.resetField('baseURL'),
      }),
      accountId && h(SettingsValueField, {
        key: 'account',
        id: `dsh-system1-${provider.id}-${accountId.path}`,
        label: t(accountId.label),
        hint: t(accountId.hint),
        overriddenLabel: t('overridden'),
        resetLabel: t('reset'),
        invalidLabel: t('invalidAccountId'),
        disabled,
        ...view.fields[accountId.path]!,
        onEdit: (text: string) => actions.edit(accountId.path, text),
        onReset: () => actions.resetField(accountId.path),
      }),
      provider.localModels && h(SettingsValueField, {
        key: 'upstreamModel', id: `dsh-system1-${provider.id}-upstream-model`,
        label: t('upstreamModel'), hint: t('upstreamModelHint'),
        overriddenLabel: t('overridden'), resetLabel: t('reset'), invalidLabel: t('required'),
        disabled, ...view.fields.upstreamModel!,
        onEdit: (text: string) => actions.edit('upstreamModel', text),
        onReset: () => actions.resetField('upstreamModel'),
      }),
      provider.localModels && provider.localModels.length > 1 && h(SelectField, {
        key: 'runtimeModel', id: `dsh-system1-${provider.id}-runtime-model`,
        label: t('runtimeModel'),
        hint: t(view.fields.model!.text === 'clef-flash-local:9b-q8_0' ? 'clefFlashOllamaHint' : 'runtimeModelHint'),
        overridden: view.fields.model!.overridden, invalid: view.fields.model!.invalid,
        invalidLabel: t('required'), disabled, t, onReset: () => actions.resetField('model'),
      }, h(Dropdown, {
        id: `dsh-system1-${provider.id}-model-select`, label: t('runtimeModel'),
        value: view.fields.model!.text, placeholder: t('fallbackChooseModel'), disabled,
        invalid: view.fields.model!.invalid,
        options: provider.localModels.map((id) => ({
          id, label: id === VERIFIED_LEMONDECIDER[0] ? t('lemonDeciderPreset') : id,
          icon: providerIcon(provider.id),
          tags: [...modelTags(t, provider.id, id), ...decisionInputKinds
            .filter(input => decisionInputs(localSystemOnePreset(id).capabilities).includes(input.id))
            .map(input => inputLabel(ctx, input))],
        })),
        onChange: (model: string) => actions.edit('model', model),
      })),
      provider.localModels && connectionSwitch(t('allowRemoteEndpoint'), t('allowRemoteEndpointHint'),
        'allowRemote', view.fields.allowRemote!, disabled, actions.edit),
      h(SettingsValueField, {
        key: 'timeout',
        id: `dsh-system1-${provider.id}-timeout`,
        label: t('timeout'),
        hint: t(provider.timeoutHint),
        overriddenLabel: t('overridden'),
        resetLabel: t('reset'),
        invalidLabel: t('invalidTimeout'),
        numeric: true,
        disabled,
        ...view.fields.timeoutMs!,
        onEdit: (text: string) => actions.edit('timeoutMs', text),
        onReset: () => actions.resetField('timeoutMs'),
      }),
      provider.note && h('p', { key: 'note', style: settingsHintStyle }, t(provider.note)),
    ],
  })
  return h('div', { style: settingsPageStyle }, form,
    props.instance && props.models ? h(ProviderConnectionTest, {
      key: JSON.stringify([props.instance.providerId, props.scope.getSnapshot().revision, credentialRevision]),
      ctx, binding: props.instance, models: props.models,
      modelLabel: (id: string) => modelLabel(t, provider.id, id),
      disabled: disabled || view.shell.dirty || view.shell.saving || view.shell.invalid,
    }) : !props.instance && h('p', { style: settingsHintStyle }, t('enableToTest')))
}

function connectionTextSpec(field: string, options?: readonly string[]): SettingsFieldSpec {
  return {
    field,
    format: (value) => typeof value === 'string' ? value : '',
    parse(text) {
      const value = text.trim()
      if (!value) return { kind: 'clear' }
      return !options || options.includes(value) ? { kind: 'set', value } : undefined
    },
  }
}

function connectionSwitchSpec(field: string): SettingsFieldSpec {
  return {
    field,
    format: (value) => value === true ? 'true' : 'false',
    parse: (text) => text === 'true' || text === 'false' ? { kind: 'set', value: text === 'true' } : undefined,
  }
}

function connectionSwitch(
  label: string, hint: string, field: string, state: SettingsFieldState, disabled: boolean,
  onEdit: (field: string, value: string) => void,
) {
  return h('section', { key: field, style: featureSwitchCardStyle },
    h('div', { style: catalogHeadingStyle },
      h('h5', { style: sectionTitleStyle }, label),
      h('p', { style: settingsHintStyle }, hint)),
    h(Switch, { label, checked: state.text === 'true', disabled,
      onChange: (checked: boolean) => onEdit(field, String(checked)) }))
}

const endpointSpec: SettingsFieldSpec = {
  field: 'baseURL',
  format: (value) => typeof value === 'string' ? value : '',
  parse: (text) => {
    if (text.trim() === '') return { kind: 'clear' }
    const normalized = normalizeEndpoint(text)
    return normalized ? { kind: 'set', value: normalized } : undefined
  },
}

const senseNovaEndpointSpec: SettingsFieldSpec = {
  ...endpointSpec,
  parse: (text) => {
    if (!text.trim()) return { kind: 'clear' }
    const value = normalizeSenseNovaBaseURL(text)
    return value ? { kind: 'set', value } : undefined
  },
}

const accountIdSpec: SettingsFieldSpec = {
  field: 'accountId',
  format: (value) => typeof value === 'string' ? value : '',
  parse: (text) => {
    const normalized = normalizeCloudflareAccountId(text)
    if (normalized === undefined) return undefined
    return normalized === '' ? { kind: 'clear' } : { kind: 'set', value: normalized }
  },
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function parseModelRow(text: string): FallbackModelDraft | undefined {
  const row = objectValue(parseJson(text))
  return typeof row.provider === 'string' && row.provider.trim() !== '' &&
    typeof row.model === 'string' && row.model.trim() !== ''
    ? { provider: row.provider.trim(), model: row.model.trim() }
    : undefined
}

function settingsFormLabels(t: Copy): SettingsFormLabels {
  return {
    unavailable: t('unavailable'),
    readOnly: t('readOnly'),
    saveFailed: t('saveFailed'),
    save: t('save'),
    saving: t('saving'),
  }
}

function settingsState(t: Copy, status: string | undefined) {
  if (status === 'loading') return h('p', { role: 'status', style: settingsHintStyle }, t('loading'))
  if (status === 'unavailable' || status === undefined)
    return h('p', { role: 'note', style: settingsHintStyle }, t('unavailable'))
  return null
}

function objectValue(value: unknown): ConfigValues {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as ConfigValues
    : {}
}

function normalizeEndpoint(value: string): string | undefined {
  const normalized = value.trim().replace(/\/+$/u, '')
  try {
    const parsed = new URL(normalized)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return normalized
  } catch {
    return undefined
  }
  return undefined
}

function normalizeCloudflareAccountId(value: string): string | undefined {
  const normalized = value.trim()
  return normalized.length === 0 || normalized.length === 32
    ? normalized
    : undefined
}

// Copies of the primitives' settings-form fields.module.css rules, for the select fields only.
const fieldStyle = { display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 0' }
const fieldHeadStyle = { display: 'flex', alignItems: 'center', gap: 8 }
const fieldLabelStyle = {
  flex: 1,
  minWidth: 0,
  fontSize: 13,
  fontWeight: 500,
  lineHeight: 1.5,
  color: 'var(--dsw-alias-label-primary)',
}
const fieldBadgesStyle = { display: 'inline-flex', alignItems: 'center', gap: 8 }
const fieldResetStyle = {
  border: 'none',
  background: 'none',
  padding: 0,
  font: 'inherit',
  fontSize: 12,
  lineHeight: 1.5,
  color: 'var(--dsw-alias-label-secondary)',
  cursor: 'pointer',
}
const fieldInvalidStyle = {
  margin: 0,
  fontSize: 12,
  lineHeight: 1.5,
  color: 'var(--dsw-alias-state-error-primary)',
}
// The plugin inventory's preset switcher trigger, stretched to fill its grid cell.
const dropdownTriggerStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  width: '100%',
  minWidth: 0,
  height: 36,
  padding: '0 14px',
  border: 'none',
  borderRadius: 'var(--dsw-radius-md)',
  background: 'var(--dsw-alias-bg-module-platform)',
  color: 'var(--dsw-alias-label-primary)',
  font: 'inherit',
  fontSize: 14,
  lineHeight: '22px',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
}
const dropdownLabelStyle = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }
const dropdownInvalidStyle = { boxShadow: 'inset 0 0 0 1px var(--dsw-alias-state-error-primary)' }
const dropdownDisabledStyle = { color: 'var(--dsw-alias-label-tertiary)', cursor: 'default' }
const modelPairStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: 8,
  flex: 1,
  minWidth: 0,
}
const selectStackStyle = { display: 'flex', flexDirection: 'column', gap: 8 }
const fallbackRowStyle = { display: 'flex', alignItems: 'center', gap: 8 }
const settingsHintStyle = {
  margin: 0,
  fontSize: 12,
  lineHeight: 1.5,
  color: 'var(--dsw-alias-label-tertiary)',
}
const modelSupportStyle = { ...settingsHintStyle, gridColumn: '1 / -1' }
const issueLinksSectionStyle = { display: 'flex', flexDirection: 'column', gap: 8 }
const issueLinksStyle = { display: 'flex', flexWrap: 'wrap', gap: '8px 16px', fontSize: 13, lineHeight: 1.5 }
const issueLinkStyle = {
  color: 'var(--dsw-alias-label-secondary)',
  textDecoration: 'underline',
  textUnderlineOffset: 3,
}
const scrollTabsStyle = { overflowX: 'auto' as const, minWidth: 0 }
const directoryTitleStyle = {
  margin: 0, flex: 1, fontSize: 16, fontWeight: 600, lineHeight: 1.5,
  color: 'var(--dsw-alias-label-primary)',
}
const catalogHeadingStyle = { display: 'flex', flexDirection: 'column' as const, gap: 5 }
const sectionTitleStyle = {
  margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.5,
  color: 'var(--dsw-alias-label-primary)',
}
const directoryCardStyle = {
  display: 'grid', gap: 8, padding: '12px 14px',
  borderRadius: 'var(--dsw-radius-md)',
  background: 'var(--dsw-alias-bg-module-platform)',
}
const routeCardStyle = { ...directoryCardStyle, marginTop: 8 }
const featureSwitchCardStyle = {
  ...directoryCardStyle, gridTemplateColumns: '1fr auto', alignItems: 'center',
  padding: '14px 16px',
}
const catalogListStyle = { margin: 0, paddingInlineStart: 18, fontSize: 13, lineHeight: 1.7 }
const modelUsageStyle = { display: 'flex', flexWrap: 'wrap' as const, gap: 6 }
const filterButtonStyle = {
  background: 'var(--dsw-alias-bg-module-platform)', color: 'var(--dsw-alias-label-primary)',
  padding: '5px 11px', border: 0, borderRadius: 14, cursor: 'pointer', font: 'inherit', fontSize: 13,
}
const textLinkStyle = {
  border: 0, padding: 0, background: 'none', font: 'inherit', fontSize: 13, textAlign: 'start' as const,
  color: 'var(--dsw-alias-label-primary)', textDecoration: 'underline', textUnderlineOffset: 3,
  cursor: 'pointer',
}
const warningStyle = { ...settingsHintStyle, color: 'var(--dsw-alias-label-secondary)', paddingInlineStart: 10,
  borderInlineStart: '2px solid currentColor' }
const previewStyle = {
  display: 'grid', gridTemplateColumns: 'minmax(2ch, auto) 1fr', margin: 0, gap: '5px 14px',
  fontSize: 13, lineHeight: 1.5,
}
const previewLabelStyle = { fontWeight: 500 }
const previewValueStyle = { margin: 0, overflowWrap: 'anywhere' as const }
const checkboxStyle = { display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }
const deploymentInputStyle = {
  ...dropdownTriggerStyle, boxSizing: 'border-box' as const, border: '1px solid currentColor', cursor: 'text',
}
