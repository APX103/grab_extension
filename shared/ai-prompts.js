// shared/ai-prompts.js

/**
 * 构建选择器生成的 AI Prompt
 * @param {Object} context
 * @param {string} context.userIntent - 用户意图描述
 * @param {Object} context.sampleElement - 示例元素信息
 * @param {string[]} [context.fields] - 用户指定的字段列表
 * @returns {string}
 */
export function buildSelectorGenerationPrompt(context) {
  const { userIntent, sampleElement, fields } = context;
  
  const elementContext = formatElementContext(sampleElement);
  const fieldsHint = fields ? `用户需要的字段：${fields.join('、')}` : '';
  
  return `分析以下 DOM 结构，为用户需要的每个字段生成 3-5 个 CSS 选择器。

用户意图：${userIntent}
${fieldsHint}

示例元素上下文：
${elementContext}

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
    "stability": ["高", "中", ...],
    "fieldType": "text|number|link|media|time|identifier"
  }
}

注意：
- 选择器必须是有效的 CSS 选择器
- 如需提取属性值，使用 "selector@attribute" 格式，如 "img@src"
- 为每个字段至少提供 3 个备选选择器
- 按可靠性从高到低排序`;
}

/**
 * 格式化元素上下文信息
 * @param {Object} element
 * @returns {string}
 */
function formatElementContext(element) {
  if (!element) return '(无示例元素)';
  
  const lines = [];
  
  lines.push(`标签: ${element.tag || '未知'}`);
  
  if (element.text) {
    const displayText = element.text.length > 100 
      ? element.text.substring(0, 100) + '...' 
      : element.text;
    lines.push(`文本: "${displayText}"`);
  }
  
  if (element.attributes && Object.keys(element.attributes).length > 0) {
    lines.push('属性:');
    for (const [key, value] of Object.entries(element.attributes)) {
      lines.push(`  ${key}: "${value}"`);
    }
  }
  
  if (element.parent) {
    lines.push(`父元素: ${element.parent}`);
  }
  
  if (element.grandparent) {
    lines.push(`祖父元素: ${element.grandparent}`);
  }
  
  return lines.join('\n');
}

/**
 * 解析 AI 返回的选择器响应
 * @param {string} response - AI 响应文本
 * @returns {Object} 解析后的选择器配置
 */
export function parseAISelectorResponse(response) {
  try {
    // 尝试提取 JSON（可能被 markdown 代码块包裹）
    let jsonStr = response;
    
    // 处理 markdown 代码块
    const codeBlockMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      jsonStr = codeBlockMatch[1].trim();
    }
    
    // 尝试找到 JSON 对象
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }
    
    const parsed = JSON.parse(jsonStr);
    
    // 验证并标准化结构
    return normalizeSelectors(parsed);
  } catch (error) {
    console.error('Failed to parse AI response:', error.message);
    return {};
  }
}

/**
 * 标准化选择器配置
 * @param {Object} parsed - 解析后的原始对象
 * @returns {Object}
 */
function normalizeSelectors(parsed) {
  const normalized = {};
  
  for (const [fieldName, config] of Object.entries(parsed)) {
    if (!config.selectors || !Array.isArray(config.selectors)) {
      continue;
    }
    
    normalized[fieldName] = {
      selectors: config.selectors,
      stability: config.stability || config.selectors.map(() => '中'),
      fieldType: config.fieldType || 'text',
      extractType: inferExtractType(config.selectors[0])
    };
  }
  
  return normalized;
}

/**
 * 根据选择器推断提取类型
 * @param {string} selector
 * @returns {string}
 */
function inferExtractType(selector) {
  if (selector.includes('@')) {
    return 'attribute';
  }
  if (selector.includes('img') || selector.includes('a[href]')) {
    return 'attribute';
  }
  return 'text';
}

/**
 * 构建表头推荐的 AI Prompt
 * @param {Object} context
 * @param {string} context.userIntent - 用户意图
 * @param {Object} context.pageStructure - 页面结构信息
 * @returns {string}
 */
export function buildHeaderRecommendationPrompt(context) {
  const { userIntent, pageStructure } = context;
  
  return `分析以下页面结构，根据用户意图推荐数据表头。

用户意图：${userIntent}

页面信息：
- URL: ${pageStructure.url || '未知'}
- 标题: ${pageStructure.title || '未知'}
- 检测到的列表: ${JSON.stringify(pageStructure.lists || [], null, 2)}

请返回 JSON 格式的推荐表头：
{
  "recommendedHeaders": [
    {
      "name": "字段名称",
      "fieldType": "text|number|link|media|time|identifier",
      "description": "字段说明",
      "confidence": 0.0-1.0
    }
  ]
}

注意：
- 根据页面内容和用户意图推荐 3-8 个最相关的字段
- confidence 表示该字段在页面中存在的把握度
- fieldType 必须是以下之一：text, number, link, media, time, identifier`;
}
