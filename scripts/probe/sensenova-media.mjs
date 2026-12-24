// Run against a local HTTP server with the two upstream conveyor examples.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import System1 from '../../lib/index.js'
import * as sense from '../../lib/providers/sensenova/index.js'

const assets = process.argv[2]
assert.ok(assets, 'Pass the examples/assets directory of OpenSenseNova/SenseNova-Decision.')
const attachment = (file, mediaType) => ({ mediaType, data: readFileSync(join(assets, file)).toString('base64') })
const image = attachment('parcels.jpg', 'image/jpeg')
const video = attachment('conveyor.mp4', 'video/mp4')
const model = { provider: 'sensenova', model: sense.SENSENOVA_MODEL_ID }
const ctx = new Context()
const service = await ctx.plugin(System1, {
  defaultModel: model, operations: { locate: { enabled: true, defaultModel: model } },
})

async function run(label, input) {
  const start = performance.now()
  const result = input.source ? await ctx.system1.locate(input) : await ctx.system1.decide(input)
  const output = result.answers ?? result.matches
  console.log(JSON.stringify({ label, durationMs: Math.round(performance.now() - start),
    model: result.meta.executed, approximate: result.meta.approximate, output, error: result.error?.code }))
  if (label === 'multi_choice') assert.equal(result.meta.approximate, true)
  assert.deepEqual(result.meta.executed, model)
  assert.ok(output, label)
  return output
}

// Same reference box and overlap threshold as the upstream smoke test.
function checkBox({ left, top, right, bottom }) {
  const overlap = Math.max(0, Math.min(right, 0.345) - Math.max(left, 0.074))
    * Math.max(0, Math.min(bottom, 0.635) - Math.max(top, 0.158))
  const union = (right - left) * (bottom - top) + (0.345 - 0.074) * (0.635 - 0.158) - overlap
  assert.ok(overlap / union >= 0.6, 'The box missed the red parcel.')
}

try {
  const provider = await ctx.plugin(sense, {
    id: model.provider, baseURL: process.env.SENSENOVA_BASE_URL || sense.SENSENOVA_BASE_URL,
  })
  try {
    const labels = await run('multi_choice', {
      state: '客户收到的包裹破损，要求退款。',
      questions: { tags: { type: 'multi_choice', instructions: '选择客户提到的所有问题。',
        criteria: { damaged: '包裹破损', refund: '申请退款', address: '更改地址' } } },
    })
    assert.deepEqual([...labels.tags.answer.values].sort(), ['damaged', 'refund'])
    const picture = await run('image', {
      state: 'Inspect the parcels on the sorting line.', images: [image],
      questions: {
        side: { type: 'choice', instructions: 'Where is the red parcel?',
          criteria: { left: 'Left', middle: 'Middle', right: 'Right' } },
        region: { type: 'box', instructions: 'The red parcel' },
      },
    })
    assert.equal(picture.side.answer.value, 'left')
    checkBox(picture.region.answer.box)
    const [box] = await run('locate-image', { source: { type: 'image', image }, instructions: 'The red parcel' })
    checkBox(box)
    const clip = await run('video', {
      state: 'Observe the parcels moving on the conveyor belt.', videos: [video],
      questions: { order: { type: 'choice', instructions: 'Which sequence of parcel colors is shown?',
        criteria: { bry: 'Blue, red, yellow', rby: 'Red, blue, yellow', yrb: 'Yellow, red, blue', byr: 'Blue, yellow, red' } } },
    })
    assert.equal(clip.order.answer.value, 'bry')
    const [event] = await run('locate-video', { source: { type: 'video', video },
      instructions: 'Locate the full interval when the red parcel is visible on the conveyor.' })
    assert.ok(Math.abs(event.startSeconds - 2) < 1 && Math.abs(event.endSeconds - 6) < 1,
      'Expected the red parcel near 2–6 seconds.')
  } finally {
    await provider.dispose()
  }
} finally {
  await service.dispose()
}
