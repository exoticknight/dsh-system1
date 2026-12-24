import { createElement as h, useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import '@deepseek-ai/dsh-client-locale'
import type { OperationCatalogEntry } from '../contracts/operation.js'
import { connectionResult } from '../connection-wire.js'
import type { ConnectionResult } from '../connection-wire.js'
import type { ProviderComponentBinding } from '../settings-wire.js'

interface Props {
  ctx: Context
  binding: ProviderComponentBinding
  models: OperationCatalogEntry['providers'][number]['models']
  modelLabel: (id: string) => string
  disabled?: boolean
  locale?: string
}

const details = {
  section: ['Test connection', '测试连接'],
  intro: ['Check the saved provider settings with a synthetic Decision request.', '用一组固定的合成决策题检查已保存的提供商设置。'],
  model: ['Test model', '测试模型'],
  choose: ['Choose a model', '请选择模型'],
  save: ['Save changes before testing.', '请先保存更改，再测试连接。'],
  unavailable: ['Connection testing requires a compatible host and an authenticated owner.', '连接测试需要兼容的宿主，并由已认证的所有者运行。'],
  noModel: ['No fixed decision model is available to test.', '没有可测试的固定决策模型。'],
  start: ['Test connection', '测试连接'],
  consent: ['Send one synthetic request using the saved endpoint and credential. The provider may charge for the request. No fallback model will be used.', '使用已保存的端点和凭据发送一次合成请求。提供商可能收费，且不会使用备用模型。'],
  confirm: ['Send test request', '发送测试请求'],
  decline: ['Cancel', '取消'],
  running: ['Testing…', '正在测试…'],
  remoteError: ['The host could not complete the test. Reopen the provider settings before retrying.', '宿主未能完成测试。请重新打开提供商设置后再试。'],
  availability: ['Availability', '可用性'],
  credential: ['Saved credential', '已保存的凭据'],
  requested: ['Selected model', '所选模型'],
  executed: ['Upstream model', '上游实际模型'],
  latency: ['Latency', '延时'],
  cost: ['Upstream cost', '上游费用'],
  notReported: ['Not reported', '未返回'],
  questionList: ['Decision questions', '决策题结果'],
} as const

const statuses = {
  ok: ['Responded with valid answers', '已响应，且答案有效'],
  partial: ['Responded with some invalid or failed answers', '已响应，但部分答案无效或失败'],
  invalid_response: ['Returned an invalid response or no valid answers', '返回无效响应或没有有效答案'],
  authentication_rejected: ['Provider denied access', '提供商拒绝访问'],
  unavailable: ['Unavailable; check the saved provider configuration', '不可用，请检查已保存的提供商设置'],
  timeout: ['Timed out', '请求超时'],
  cancelled: ['Cancelled', '测试已取消'],
  provider_error: ['Provider request failed', '提供商请求失败'],
  not_allowed: ['Only an authenticated owner can run this test', '仅已认证的所有者可运行测试'],
  model_unavailable: ['The selected model cannot be tested', '所选模型无法测试'],
  operation_disabled: ['Decision is disabled in System1 settings', 'System1 设置中已停用决策功能'],
  busy: ['A test is running or just finished. Please try again shortly.', '正在测试或刚刚完成，请稍后重试。'],
} as const

const credentials = {
  present: ['Configured', '已配置'],
  missing: ['Not configured', '未配置'],
  not_required: ['Not required', '无需凭据'],
  unknown: ['Unknown', '未知'],
} as const

const primitives = {
  noul: ['Yes / No', '是非判断'],
  choice: ['Single choice', '单选'],
  multi_choice: ['Multi-select', '多选'],
  score: ['Score', '评分'],
  box: ['Bounding box', '定位框'],
} as const

const questionStatuses = {
  ok: ['Valid', '有效'],
  invalid_answer: ['Missing or invalid answer', '答案缺失或无效'],
  error: ['Failed', '失败'],
  unsupported: ['Unsupported', '不支持'],
  not_run: ['Not run', '未测试'],
} as const

export function ProviderConnectionTest({ ctx, binding, models, modelLabel, disabled, locale }: Props) {
  const heading = useId()
  const modelField = useId()
  const copy = ([en, zh]: readonly [string, string]) =>
    locale ? /^zh(?:-|$)/iu.test(locale) ? zh : en : ctx.locale.resolveText({ en, zh })
  const options = models.kind === 'fixed' ? models.models.filter(({ id }) =>
    binding.moduleName !== 'dsh-system1/providers/laya' || id !== 'auto') : []
  const [selected, setSelected] = useState('')
  const model = options.some(({ id }) => id === selected) ? selected
    : options.length === 1 ? options[0]?.id ?? '' : ''
  const [confirming, setConfirming] = useState(false)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<{ model: string; value: ConnectionResult | null }>()
  const active = useRef<AbortController | null>(null)
  const [transport, setTransport] = useState<{ ctx: Context }>()
  useEffect(() => {
    let disposed = false
    const fiber = ctx.inject(['remote.system1Settings'], (remoteCtx) => {
      setTransport({ ctx: remoteCtx })
      return () => {
        active.current?.abort()
        active.current = null
        if (!disposed) {
          setTransport(undefined)
          setRunning(false)
          setConfirming(false)
          setResult(undefined)
        }
      }
    })
    return () => {
      disposed = true
      void fiber.dispose()
    }
  }, [ctx])
  useEffect(() => {
    setConfirming(false)
    if (disabled) {
      active.current?.abort()
      active.current = null
      setRunning(false)
      setResult(undefined)
    }
  }, [disabled, model])

  const run = async () => {
    if (!binding.connectionTest || !transport || !model || !confirming || disabled || active.current) return
    const controller = new AbortController()
    active.current = controller
    setConfirming(false)
    setRunning(true)
    setResult(undefined)
    try {
      const response = await transport.ctx.remote.system1Settings.testConnection(
        { rowId: binding.rowId, providerId: binding.providerId, model, confirmed: true }, controller.signal,
      )
      if (controller.signal.aborted) return
      setResult({ model, value: response.ok ? connectionResult.parse(response.value) : null })
    } catch {
      if (!controller.signal.aborted) setResult({ model, value: null })
    } finally {
      if (active.current === controller) {
        active.current = null
        if (!controller.signal.aborted) setRunning(false)
      }
    }
  }

  const display = result?.model === model && !disabled ? result : undefined
  const blocked = !!disabled || !transport || running
  const status = !binding.connectionTest ? details.unavailable : !options.length ? details.noModel
    : disabled ? details.save : undefined
  return h('section', { 'aria-labelledby': heading, style: panel },
    h('h4', { id: heading, style: headingStyle }, copy(details.section)),
    h('p', { style: hint }, copy(status ?? details.intro)),
    binding.connectionTest && !!options.length && h('div', { style: stack },
      h('label', { htmlFor: modelField, style: label }, copy(details.model)),
      h('select', {
        id: modelField, style: select, value: model, disabled: blocked,
        onChange: (event: ChangeEvent<HTMLSelectElement>) => {
          setSelected(event.currentTarget.value)
          setConfirming(false)
          setResult(undefined)
        },
      },
        h('option', { value: '', disabled: true }, copy(details.choose)),
        ...options.map(({ id }) => h('option', { key: id, value: id }, modelLabel(id)))),
      confirming && !blocked ? h('div', { style: confirmation },
        h('p', { role: 'status', style: hint }, copy(details.consent)),
        h('div', { style: actions },
          h(Button, { type: 'button', variant: 'primary', onClick: () => { void run() } }, copy(details.confirm)),
          h(Button, { type: 'button', onClick: () => setConfirming(false) }, copy(details.decline))))
        : h('div', { style: actions },
            h(Button, { type: 'button', disabled: blocked || !model, onClick: () => setConfirming(true) }, copy(details.start))),
      running && h('p', { role: 'status', style: hint }, copy(details.running)),
      display && h('div', { role: 'status', 'aria-live': 'polite', style: stack },
        display.value ? renderResult(display.model, display.value, copy)
          : h('p', { style: hint }, copy(details.remoteError)))))
}

function renderResult(model: string, result: ConnectionResult, copy: (pair: readonly [string, string]) => string) {
  const fields = [
    [copy(details.availability), copy(statuses[result.status])],
    [copy(details.credential), copy(credentials[result.credential])],
    [copy(details.requested), result.model ?? model],
    [copy(details.executed), result.reportedModel ?? copy(details.notReported)],
    [copy(details.latency), result.durationMs === undefined ? copy(details.notReported) : result.durationMs + ' ms'],
    [copy(details.cost), result.costUsd === undefined ? copy(details.notReported) : 'US$' + result.costUsd.toString()],
  ]
  return h('div', { style: stack },
    h('dl', { style: grid },
      ...fields.map(([name, value]) => h('div', { key: name, style: stack },
        h('dt', { style: hint }, name), h('dd', { style: valueStyle }, value)))),
    h('ul', { 'aria-label': copy(details.questionList), style: list }, ...result.questions.map(({ primitive, status }) =>
      h('li', { key: primitive }, h(Tag, { tone: 'neutral' },
        copy(primitives[primitive]) + ': ' + copy(questionStatuses[status]))))))
}

const panel = { display: 'grid', gap: 8, borderBlockStart: '1px solid var(--dsw-alias-separator-primary)', paddingBlock: '12px' }
const stack = { display: 'grid', gap: 6, minWidth: 0 }
const actions = { display: 'flex', flexWrap: 'wrap', gap: 8 } as const
const headingStyle = { margin: 0, fontSize: 14, fontWeight: 600 }
const label = { fontSize: 13, fontWeight: 500 }
const hint = { margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--dsw-alias-label-secondary)' }
const select = { padding: '0 12px', minHeight: 36, font: 'inherit', color: 'var(--dsw-alias-label-primary)',
  background: 'var(--dsw-alias-bg-module-platform)', border: 'none', borderRadius: 'var(--dsw-radius-md)' }
const confirmation = { ...stack, background: 'var(--dsw-alias-bg-module-platform)', borderRadius: 'var(--dsw-radius-md)', padding: 12 }
const grid = { margin: '8px 0', display: 'grid', gap: '8px 12px', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }
const valueStyle = { margin: 0, fontSize: 13, overflowWrap: 'anywhere' as const }
const list = { listStyle: 'none', padding: 0, margin: 0, ...actions }
