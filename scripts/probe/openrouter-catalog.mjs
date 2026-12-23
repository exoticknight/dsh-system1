// Public metadata only. Does not load credentials or issue inference requests.
const fetchCatalog = async (path) => {
  const response = await fetch(`https://openrouter.ai/api/v1/${path}`, {
    redirect: 'error', signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new Error(`OpenRouter metadata returned HTTP ${response.status}.`)
  return (await response.json()).data
}

const models = await fetchCatalog('models?output_modalities=decisions')
const ids = Array.from(new Set(process.argv.slice(2)))
const selected = ids.length ? ids.map((id) => {
  const model = models.find((entry) => entry.id === id)
  if (!model) throw new Error(`Decision model not in the public catalog: ${id}`)
  return model
}) : models

console.log(JSON.stringify(await Promise.all(selected.map(async (model) => ({
  id: model.id,
  contextLength: model.context_length,
  inputs: model.architecture.input_modalities,
  pricing: model.pricing,
  ...(ids.length ? {
    endpoints: (await fetchCatalog(`models/${model.id.split('/').map(encodeURIComponent).join('/')}/endpoints`))
      .endpoints.map(({ name, provider_name, tag, pricing }) => ({ name, provider: provider_name, tag, pricing })),
  } : {}),
}))), null, 2))
