# 多层选择器策略设计方案

**日期**: 2026-01-27  
**状态**: 已确认  
**关联**: 智能网页爬取助手 - AI 集成改进

---

## 概述

针对"不同网站结构差异大，CSS 选择器难以通用"的问题，设计多层选择器策略，提高数据提取的适应性和可靠性。

---

## 一、选择器优先级层次

为每个字段生成一组"选择器链"，按可靠性从高到低排列：

| 优先级 | 层次 | 示例 | 稳定性 |
|-------|------|------|-------|
| 1 | Schema.org 微数据 | `[itemprop="name"]`, `[itemprop="price"]` | 最高 |
| 2 | 语义化 HTML 标签 | `article h2`, `time[datetime]`, `address` | 高 |
| 3 | ARIA/data 属性 | `[aria-label*="..."]`, `[data-*]`, `[role="..."]` | 中高 |
| 4 | 模糊 class 匹配 | `[class*="title"]`, `[class*="desc"]` | 中 |
| 5 | 结构位置选择器 | `.item > div:first-child`, `:nth-child(2)` | 低 |

---

## 二、通用化字段类型分类

按**数据性质**而非领域分类，保持通用性：

| 字段类型 | 说明 | 优先选择器策略 |
|---------|------|--------------|
| **文本内容** | 标题、名称、描述 | 标题标签(h1-h6)、`[itemprop]`、语义容器 |
| **数值** | 任何数字数据 | `[data-*]` 属性、包含数字的文本节点 |
| **链接** | URL、跳转地址 | `a[href]`、`[data-href]`、`[data-url]` |
| **媒体** | 图片、视频 | `img[src]`、`[data-src]`、`source[src]` |
| **时间** | 日期、时间戳 | `time[datetime]`、`[data-time]` |
| **标识** | ID、编号 | `[data-id]`、`[id]`、唯一标识属性 |

---

## 三、AI Prompt 设计

### 3.1 输入增强

提供更多 DOM 上下文给 AI：

```json
{
  "sampleElement": {
    "tag": "span",
    "text": "示例文本",
    "attributes": {
      "class": "item-title",
      "data-id": "123",
      "itemprop": "name"
    },
    "parent": "div.item-info",
    "grandparent": "div.item-card"
  }
}
```

### 3.2 Prompt 模板

```
分析以下 DOM 结构，为用户需要的每个字段生成 3-5 个 CSS 选择器。

生成规则：
1. 优先使用语义化属性（itemprop、aria-*、data-*、role）
2. 其次使用 HTML 语义标签（h1-h6、time、address、a）
3. 再次使用属性模糊匹配（[class*="..."]、[id*="..."]）
4. 最后考虑结构位置选择器

每个选择器需标注"稳定性"：高/中/低

返回 JSON 格式：
{
  "字段名": {
    "selectors": ["选择器1", "选择器2", ...],
    "stability": ["高", "中", ...]
  }
}
```

---

## 四、选择器执行与验证机制

### 4.1 级联尝试策略

```javascript
async function extractField(container, fieldConfig) {
  const { selectors, stability } = fieldConfig;
  
  for (let i = 0; i < selectors.length; i++) {
    const selector = selectors[i];
    const result = tryExtract(container, selector);
    
    if (result && isValidResult(result)) {
      return {
        value: result,
        usedSelector: selector,
        stability: stability[i]
      };
    }
  }
  
  return { value: null, usedSelector: null, stability: null };
}
```

### 4.2 结果有效性验证

| 字段类型 | 验证规则 |
|---------|---------|
| 文本内容 | 非空、长度 > 1、不是纯符号 |
| 数值 | 包含数字、可解析 |
| 链接 | 以 http/https 开头或 / 开头 |
| 媒体 | 是有效 URL 或 data URI |
| 时间 | 可解析为日期对象 |

### 4.3 提取报告

预览阶段向用户展示选择器使用情况：

```
✅ 标题：使用 [itemprop="name"]（稳定性：高）
✅ 链接：使用 a[href]（稳定性：高）
⚠️ 描述：使用 [class*="desc"]（稳定性：中）
❌ 作者：所有选择器均失败
```

---

## 五、失败时的用户介入机制

### 5.1 点击选择模式

当自动选择器失败时，用户可手动选择：

1. 点击"手动选择"按钮
2. 页面元素悬停时高亮显示
3. 用户点击目标元素
4. 系统自动生成选择器

```javascript
function generateSelectorFromElement(element) {
  const strategies = [
    () => getByIdOrItemprop(element),      // 优先 id/itemprop
    () => getByDataAttribute(element),      // data-* 属性
    () => getByUniqueClass(element),        // 唯一 class
    () => getByNthChild(element)            // 结构路径（兜底）
  ];
  
  for (const strategy of strategies) {
    const selector = strategy();
    if (selector && isUnique(selector)) {
      return selector;
    }
  }
}
```

### 5.2 选择器编辑器（高级用户）

提供输入框让用户直接编辑 CSS 选择器：

```
字段：作者
选择器：[  .meta > .author  ] [测试]
```

---

## 六、与现有设计的集成

此方案需要修改原设计文档的以下部分：

1. **4.1 数据流转过程** - AI 返回格式改为包含多选择器
2. **5.1 CSS 选择器智能回退机制** - 替换为本方案的级联策略
3. **侧边栏 UI** - 增加选择器状态显示和手动选择入口
4. **预览页面** - 增加提取报告展示

---

*文档版本：v1.0*  
*创建日期：2026-01-27*
