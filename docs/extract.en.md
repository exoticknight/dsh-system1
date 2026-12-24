# Extract named values from source text

[简体中文](extract.md) | [English](extract.en.md)

Use **Extract** when you need a field value, such as the total and due date on an invoice. Use [Locate](locate.en.md) when you need a text passage, image region, or video time range, or [Decision](api.en.md#call-decision) when the answer is a judgment.

In **System One → Operations → Extract**, enable the operation and choose a primary model, for example **Liquid AI / d1.3**. Extract owns its route and optional fallbacks. It does not inherit Decision or Locate settings. In a headless profile, set `operations.extract` on the service to `{ enabled: true, defaultModel: { provider: 'liquid', model: 'd1.3' } }`.

```ts
const result = await ctx.system1.extract({
  text: 'ACME SA\nTotal: 1234.50 EUR\nPay before 3 April 2026',
  fields: {
    issuer: { type: 'text', instructions: 'Who issued the invoice?' },
    total: { type: 'number', unit: 'EUR', instructions: 'Read the amount due.' },
    due: { type: 'date', instructions: 'Read the due date.' },
  },
})
if (result.status === 'ok' && result.fields.total.status === 'ok') {
  const { value, unit, evidence } = result.fields.total.answer
  // value is a number or null; evidence identifies the original amount in the text.
}
```

- Each field returns an answer or a field-local error. A value of `null` with no evidence means the provider did not find it; `null` with evidence means it found a passage but could not parse a value. Dates are ISO `YYYY-MM-DD`. Numeric units describe what was read, not a currency or unit conversion.
- Liquid also returns `presenceProbability`: its estimate that the field is present in the source.
- Evidence carries the exact source snippet and a half-open Unicode code point range. Use `toUtf16Range(text, start, end)` from `dsh-system1` before calling JavaScript `slice`. A malformed field does not discard good siblings. If every requested field is missing or malformed, the operation tries the next configured model; a valid null or a provider-reported field error counts as a result.
- The second argument accepts an explicit `model`, `signal`, and `timeoutMs`. An explicit model bypasses fallbacks, but the operation must still be enabled. Use `meta.executed` to see which provider and model answered.

All four hosted Liquid models provide the documented [text, number, and date fields](https://docs.liquid.ai/lfm/models/d1#read-a-value). Each request can contain up to 128 named fields; Liquid limits the source plus each field’s instructions and optional unit to 250,000 UTF-8 bytes and the encoded body to under 4.5 MB. Input for this operation is one source text. Ranged number estimates, image regions, and externally generated JSON are different tasks.

To expose `system1_extract` to the Agent, enable its tool under Extract after selecting an available primary model. The tool uses the same route and takes the same `text` and `fields`.
