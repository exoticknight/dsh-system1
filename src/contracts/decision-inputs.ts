import type { ModelCapabilities } from './provider.js'

export const decisionInputKinds = [
  { id: 'text', title: 'Text or JSON', translations: { 'zh-CN': '文本或 JSON' } },
  { id: 'image', title: 'Image', translations: { 'zh-CN': '图片' } },
  { id: 'audio', title: 'Audio', translations: { 'zh-CN': '音频' } },
  { id: 'video', title: 'Video', translations: { 'zh-CN': '视频' } },
  { id: 'document', title: 'PDF', translations: { 'zh-CN': 'PDF' } },
] as const

export function decisionInputs(capabilities: ModelCapabilities) {
  return [
    'text',
    ...(capabilities.images ? ['image'] : []),
    ...(capabilities.audio ? ['audio'] : []),
    ...(capabilities.videos ? ['video'] : []),
    ...(capabilities.documents ? ['document'] : []),
  ]
}
