# 从原文提取具名字段

[简体中文](extract.md) | [English](extract.en.md)

要读取发票金额、到期日等字段，用 **提取**；要找原文片段、图片区域或视频时间段，用[定位](locate.md)；要判断、分类或评分，用[决策](api.md#调用决策)。

在 **System One → 操作 → 提取** 启用并选择主模型，例如 **Liquid AI / d1.3**。提取有自己的主模型和备用路由，不继承决策或定位配置。无界面 profile 可将服务上的 `operations.extract` 设为 `{ enabled: true, defaultModel: { provider: 'liquid', model: 'd1.3' } }`。

```ts
const result = await ctx.system1.extract({
  text: '甲方公司\n应付 1234.50 CNY\n到期 2026 年 4 月 3 日',
  fields: {
    issuer: { type: 'text', instructions: '发票由谁开具？' },
    total: { type: 'number', unit: 'CNY', instructions: '读取应付金额。' },
    due: { type: 'date', instructions: '读取付款到期日。' },
  },
})
if (result.status === 'ok' && result.fields.total.status === 'ok') {
  const { value, unit, evidence } = result.fields.total.answer
  // value 为数值或 null；evidence 指向原文中的金额。
}
```

- 每个字段单独返回答案或错误。`value: null` 且没有证据，表示模型未找到；`value: null` 但有证据，表示找到了片段却无法解读。日期统一为 ISO `YYYY-MM-DD`；数值单位表示原文中的单位，不做单位或汇率换算。
- Liquid 还返回 `presenceProbability`，表示模型估计原文包含该字段的概率。
- 证据包含原文片段和左闭右开的 Unicode 码点区间。用 JavaScript 的 `slice` 前，先调用 `dsh-system1` 导出的 `toUtf16Range(text, start, end)`。某个字段格式错误不影响其他有效字段。所有请求字段都缺失或格式错误时，操作会尝试下一个备用模型；合法的 null 或服务商明确返回的字段错误都算有效结果。
- 第二个参数支持 `model`、`signal` 和 `timeoutMs`。显式选模会跳过备用路由，但仍须启用操作。用 `meta.executed` 查看实际执行的提供商和模型。

Liquid 的四个托管版本均提供官方的[文本、数值和日期读取](https://docs.liquid.ai/lfm/models/d1#read-a-value)。每次最多 128 个字段；原文加任一字段的指令和可选单位最多 250,000 UTF-8 字节，整个编码请求体须小于 4.5 MB。此操作以一段原文为输入；范围估计、图片框选和生成任意 JSON 是不同任务。

需要让 Agent 调用时，请在选好可用主模型后打开提取的 Agent 工具。工具名为 `system1_extract`，接收相同的 `text` 和 `fields`，沿用提取路由。
