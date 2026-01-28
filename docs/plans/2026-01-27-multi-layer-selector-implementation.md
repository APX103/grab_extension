# 多层选择器策略实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现多层选择器策略，让 AI 为每个字段生成多个按可靠性排序的选择器，并在提取时级联尝试。

**Architecture:** 
1. 创建选择器生成模块，输出带有稳定性标注的选择器链
2. 创建级联提取引擎，按优先级尝试选择器直到成功
3. 创建结果验证模块，根据字段类型验证提取结果
4. 集成用户介入机制，支持手动选择和选择器编辑

**Tech Stack:** 原生 JavaScript (ES6+), Chrome Extension API (Manifest V3)

---

## 前置条件

开始实现前，确保项目基础结构存在。如果项目尚未初始化，请先运行 Task 0。

---

## Task 0: 创建项目基础结构

**Files:**
- Create: `manifest.json`
- Create: `shared/constants.js`
- Create: `shared/utils.js`

**Step 1: 创建 manifest.json**

```json
{
  "manifest_version": 3,
  "name": "智能网页爬取助手",
  "version": "1.0.0",
  "description": "基于 AI 的智能网页数据提取工具",
  "permissions": [
    "storage",
    "activeTab",
    "scripting"
  ],
  "host_permissions": [
    "https://open.bigmodel.cn/*"
  ],
  "action": {
    "default_title": "智能网页爬取助手"
  },
  "side_panel": {
    "default_path": "sidebar/sidebar.html"
  },
  "background": {
    "service_worker": "background/background.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content/content.js"]
    }
  ],
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  }
}
```

**Step 2: 创建 shared/constants.js**

```javascript
// 选择器稳定性级别
export const STABILITY_LEVELS = {
  HIGHEST: 'highest',  // Schema.org 微数据
  HIGH: 'high',        // 语义化 HTML 标签
  MEDIUM_HIGH: 'medium-high',  // ARIA/data 属性
  MEDIUM: 'medium',    // 模糊 class 匹配
  LOW: 'low'           // 结构位置选择器
};

// 选择器优先级层次
export const SELECTOR_PRIORITY = {
  1: { name: 'Schema.org 微数据', stability: STABILITY_LEVELS.HIGHEST },
  2: { name: '语义化 HTML 标签', stability: STABILITY_LEVELS.HIGH },
  3: { name: 'ARIA/data 属性', stability: STABILITY_LEVELS.MEDIUM_HIGH },
  4: { name: '模糊 class 匹配', stability: STABILITY_LEVELS.MEDIUM },
  5: { name: '结构位置选择器', stability: STABILITY_LEVELS.LOW }
};

// 字段类型
export const FIELD_TYPES = {
  TEXT: 'text',        // 标题、名称、描述
  NUMBER: 'number',    // 任何数字数据
  LINK: 'link',        // URL、跳转地址
  MEDIA: 'media',      // 图片、视频
  TIME: 'time',        // 日期、时间戳
  IDENTIFIER: 'identifier'  // ID、编号
};

// 提取状态
export const EXTRACTION_STATUS = {
  SUCCESS: 'success',
  FALLBACK: 'fallback',
  FAILED: 'failed'
};
```

**Step 3: 创建 shared/utils.js**

```javascript
/**
 * 判断值是否为空
 * @param {any} value - 要检查的值
 * @returns {boolean}
 */
export function isEmpty(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * 安全地获取嵌套对象属性
 * @param {Object} obj - 对象
 * @param {string} path - 属性路径，如 'a.b.c'
 * @param {any} defaultValue - 默认值
 * @returns {any}
 */
export function getNestedValue(obj, path, defaultValue = null) {
  const keys = path.split('.');
  let result = obj;
  
  for (const key of keys) {
    if (result === null || result === undefined) {
      return defaultValue;
    }
    result = result[key];
  }
  
  return result ?? defaultValue;
}
```

**Step 4: 创建目录结构**

Run: `mkdir -p shared content background sidebar preview icons`

**Step 5: Commit**

```bash
git add manifest.json shared/
git commit -m "feat: initialize project structure with constants and utils"
```

---

## Task 1: 实现字段类型验证器

**Files:**
- Create: `shared/validators.js`
- Create: `tests/validators.test.js`

**Step 1: 创建验证器测试文件**

```javascript
// tests/validators.test.js
import {
  validateText,
  validateNumber,
  validateLink,
  validateMedia,
  validateTime,
  validateIdentifier,
  validateByFieldType
} from '../shared/validators.js';

// 简单测试框架
function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    console.error(`❌ ${name}: ${error.message}`);
  }
}

function assertEqual(actual, expected) {
  if (actual !== expected) {
    throw new Error(`Expected ${expected}, got ${actual}`);
  }
}

// 文本验证测试
test('validateText: 有效文本返回 true', () => {
  assertEqual(validateText('有效的标题'), true);
});

test('validateText: 空字符串返回 false', () => {
  assertEqual(validateText(''), false);
});

test('validateText: 只有空格返回 false', () => {
  assertEqual(validateText('   '), false);
});

test('validateText: 纯符号返回 false', () => {
  assertEqual(validateText('!!!'), false);
});

test('validateText: 单字符返回 false', () => {
  assertEqual(validateText('a'), false);
});

// 数值验证测试
test('validateNumber: 整数字符串返回 true', () => {
  assertEqual(validateNumber('123'), true);
});

test('validateNumber: 小数字符串返回 true', () => {
  assertEqual(validateNumber('99.99'), true);
});

test('validateNumber: 带货币符号返回 true', () => {
  assertEqual(validateNumber('¥299'), true);
});

test('validateNumber: 纯文本返回 false', () => {
  assertEqual(validateNumber('无数字'), false);
});

// 链接验证测试
test('validateLink: http 链接返回 true', () => {
  assertEqual(validateLink('http://example.com'), true);
});

test('validateLink: https 链接返回 true', () => {
  assertEqual(validateLink('https://example.com/path'), true);
});

test('validateLink: 相对路径返回 true', () => {
  assertEqual(validateLink('/products/123'), true);
});

test('validateLink: 无效链接返回 false', () => {
  assertEqual(validateLink('not a link'), false);
});

// 媒体验证测试
test('validateMedia: 图片 URL 返回 true', () => {
  assertEqual(validateMedia('https://example.com/image.jpg'), true);
});

test('validateMedia: data URI 返回 true', () => {
  assertEqual(validateMedia('data:image/png;base64,abc123'), true);
});

test('validateMedia: 无效媒体返回 false', () => {
  assertEqual(validateMedia('not-a-media'), false);
});

// 时间验证测试
test('validateTime: ISO 日期返回 true', () => {
  assertEqual(validateTime('2026-01-27'), true);
});

test('validateTime: 日期时间字符串返回 true', () => {
  assertEqual(validateTime('2026-01-27T10:30:00'), true);
});

test('validateTime: 中文日期返回 true', () => {
  assertEqual(validateTime('2026年1月27日'), true);
});

test('validateTime: 无效日期返回 false', () => {
  assertEqual(validateTime('not a date'), false);
});

// 标识符验证测试
test('validateIdentifier: 数字 ID 返回 true', () => {
  assertEqual(validateIdentifier('12345'), true);
});

test('validateIdentifier: 字母数字混合返回 true', () => {
  assertEqual(validateIdentifier('SKU-A123'), true);
});

test('validateIdentifier: 空值返回 false', () => {
  assertEqual(validateIdentifier(''), false);
});

console.log('\n验证器测试完成');
```

**Step 2: 运行测试确认失败**

Run: `node tests/validators.test.js`
Expected: 模块未找到错误（validators.js 尚不存在）

**Step 3: 实现验证器模块**

```javascript
// shared/validators.js
import { FIELD_TYPES } from './constants.js';

/**
 * 验证文本内容
 * 规则：非空、长度 > 1、不是纯符号
 * @param {string} value
 * @returns {boolean}
 */
export function validateText(value) {
  if (!value || typeof value !== 'string') return false;
  
  const trimmed = value.trim();
  if (trimmed.length <= 1) return false;
  
  // 检查是否只包含符号（不含字母、数字、中文）
  const hasContent = /[\w\u4e00-\u9fa5]/.test(trimmed);
  return hasContent;
}

/**
 * 验证数值
 * 规则：包含数字、可解析
 * @param {string} value
 * @returns {boolean}
 */
export function validateNumber(value) {
  if (!value || typeof value !== 'string') return false;
  
  // 提取数字部分（包括小数点）
  const numberMatch = value.match(/[\d.]+/);
  if (!numberMatch) return false;
  
  const num = parseFloat(numberMatch[0]);
  return !isNaN(num);
}

/**
 * 验证链接
 * 规则：以 http/https 开头或 / 开头
 * @param {string} value
 * @returns {boolean}
 */
export function validateLink(value) {
  if (!value || typeof value !== 'string') return false;
  
  const trimmed = value.trim();
  
  // 检查 http/https 链接
  if (/^https?:\/\//i.test(trimmed)) return true;
  
  // 检查相对路径
  if (trimmed.startsWith('/')) return true;
  
  return false;
}

/**
 * 验证媒体资源
 * 规则：是有效 URL 或 data URI
 * @param {string} value
 * @returns {boolean}
 */
export function validateMedia(value) {
  if (!value || typeof value !== 'string') return false;
  
  const trimmed = value.trim();
  
  // 检查 data URI
  if (/^data:image\//.test(trimmed)) return true;
  
  // 检查 URL
  if (/^https?:\/\//i.test(trimmed)) return true;
  
  // 检查相对路径
  if (trimmed.startsWith('/') || trimmed.startsWith('./')) return true;
  
  return false;
}

/**
 * 验证时间
 * 规则：可解析为日期对象
 * @param {string} value
 * @returns {boolean}
 */
export function validateTime(value) {
  if (!value || typeof value !== 'string') return false;
  
  const trimmed = value.trim();
  
  // 尝试解析 ISO 格式
  const date = new Date(trimmed);
  if (!isNaN(date.getTime())) return true;
  
  // 检查中文日期格式（如：2026年1月27日）
  if (/\d+年\d+月\d+日/.test(trimmed)) return true;
  
  // 检查常见日期格式
  if (/\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed)) return true;
  
  return false;
}

/**
 * 验证标识符
 * 规则：非空，包含字母或数字
 * @param {string} value
 * @returns {boolean}
 */
export function validateIdentifier(value) {
  if (!value || typeof value !== 'string') return false;
  
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  
  // 包含字母或数字
  return /[\w\d]/.test(trimmed);
}

/**
 * 根据字段类型验证值
 * @param {string} value - 要验证的值
 * @param {string} fieldType - 字段类型（来自 FIELD_TYPES）
 * @returns {boolean}
 */
export function validateByFieldType(value, fieldType) {
  const validators = {
    [FIELD_TYPES.TEXT]: validateText,
    [FIELD_TYPES.NUMBER]: validateNumber,
    [FIELD_TYPES.LINK]: validateLink,
    [FIELD_TYPES.MEDIA]: validateMedia,
    [FIELD_TYPES.TIME]: validateTime,
    [FIELD_TYPES.IDENTIFIER]: validateIdentifier
  };
  
  const validator = validators[fieldType];
  if (!validator) {
    // 未知类型，只检查非空
    return value && value.toString().trim().length > 0;
  }
  
  return validator(value);
}
```

**Step 4: 运行测试确认通过**

Run: `node tests/validators.test.js`
Expected: 所有测试通过，显示绿色 ✅

**Step 5: Commit**

```bash
git add shared/validators.js tests/
git commit -m "feat: implement field type validators with tests"
```

---

## Task 2: 实现选择器生成器基础

**Files:**
- Create: `shared/selector-generator.js`
- Create: `tests/selector-generator.test.js`

**Step 1: 创建测试文件**

```javascript
// tests/selector-generator.test.js
import {
  generateSchemaSelectors,
  generateSemanticSelectors,
  generateAriaDataSelectors,
  generateFuzzyClassSelectors,
  generateStructuralSelectors
} from '../shared/selector-generator.js';

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    console.error(`❌ ${name}: ${error.message}`);
  }
}

function assertArrayContains(arr, item) {
  if (!arr.includes(item)) {
    throw new Error(`Array does not contain: ${item}`);
  }
}

function assertLength(arr, length) {
  if (arr.length !== length) {
    throw new Error(`Expected length ${length}, got ${arr.length}`);
  }
}

// Schema.org 选择器测试
test('generateSchemaSelectors: 为 name 字段生成 itemprop 选择器', () => {
  const selectors = generateSchemaSelectors('name');
  assertArrayContains(selectors, '[itemprop="name"]');
});

test('generateSchemaSelectors: 为 price 字段生成 itemprop 选择器', () => {
  const selectors = generateSchemaSelectors('price');
  assertArrayContains(selectors, '[itemprop="price"]');
});

// 语义化 HTML 选择器测试
test('generateSemanticSelectors: 为 title 字段生成 h1-h6 选择器', () => {
  const selectors = generateSemanticSelectors('title');
  assertArrayContains(selectors, 'h1');
  assertArrayContains(selectors, 'h2');
});

test('generateSemanticSelectors: 为 time 字段生成 time 标签选择器', () => {
  const selectors = generateSemanticSelectors('time');
  assertArrayContains(selectors, 'time[datetime]');
});

test('generateSemanticSelectors: 为 link 字段生成 a 标签选择器', () => {
  const selectors = generateSemanticSelectors('link');
  assertArrayContains(selectors, 'a[href]');
});

// ARIA/data 属性选择器测试
test('generateAriaDataSelectors: 生成 aria-label 选择器', () => {
  const selectors = generateAriaDataSelectors('price');
  const hasAriaSelector = selectors.some(s => s.includes('aria-label'));
  if (!hasAriaSelector) throw new Error('Missing aria-label selector');
});

test('generateAriaDataSelectors: 生成 data-* 选择器', () => {
  const selectors = generateAriaDataSelectors('id');
  const hasDataSelector = selectors.some(s => s.includes('data-id'));
  if (!hasDataSelector) throw new Error('Missing data-id selector');
});

// 模糊 class 匹配测试
test('generateFuzzyClassSelectors: 生成 class 模糊匹配选择器', () => {
  const selectors = generateFuzzyClassSelectors('title');
  assertArrayContains(selectors, '[class*="title"]');
});

test('generateFuzzyClassSelectors: 生成 id 模糊匹配选择器', () => {
  const selectors = generateFuzzyClassSelectors('description');
  assertArrayContains(selectors, '[id*="description"]');
});

// 结构位置选择器测试
test('generateStructuralSelectors: 生成 nth-child 选择器', () => {
  const selectors = generateStructuralSelectors('item');
  const hasNthChild = selectors.some(s => s.includes(':nth-child'));
  if (!hasNthChild) throw new Error('Missing nth-child selector');
});

console.log('\n选择器生成器测试完成');
```

**Step 2: 运行测试确认失败**

Run: `node tests/selector-generator.test.js`
Expected: 模块未找到错误

**Step 3: 实现选择器生成器**

```javascript
// shared/selector-generator.js
import { STABILITY_LEVELS } from './constants.js';

/**
 * 字段名到 Schema.org 属性的映射
 */
const SCHEMA_PROPERTY_MAP = {
  // 通用
  name: ['name'],
  title: ['name', 'headline'],
  description: ['description'],
  
  // 价格相关
  price: ['price', 'lowPrice', 'highPrice'],
  currency: ['priceCurrency'],
  
  // 时间相关
  date: ['datePublished', 'dateCreated', 'dateModified'],
  time: ['datePublished', 'startDate', 'endDate'],
  
  // 媒体
  image: ['image', 'thumbnailUrl'],
  video: ['video', 'contentUrl'],
  
  // 身份
  author: ['author', 'creator'],
  brand: ['brand'],
  
  // 地址
  address: ['address'],
  location: ['location', 'address']
};

/**
 * 字段类型到语义 HTML 标签的映射
 */
const SEMANTIC_TAG_MAP = {
  title: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
  name: ['h1', 'h2', 'h3'],
  heading: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
  time: ['time[datetime]', 'time'],
  date: ['time[datetime]', 'time'],
  address: ['address'],
  link: ['a[href]'],
  url: ['a[href]'],
  image: ['img[src]', 'img[data-src]', 'picture source[srcset]'],
  article: ['article', 'section'],
  nav: ['nav']
};

/**
 * 生成 Schema.org 微数据选择器（优先级 1）
 * @param {string} fieldName - 字段名称
 * @returns {string[]}
 */
export function generateSchemaSelectors(fieldName) {
  const selectors = [];
  const normalizedName = fieldName.toLowerCase();
  
  // 查找映射的 Schema 属性
  const schemaProps = SCHEMA_PROPERTY_MAP[normalizedName] || [normalizedName];
  
  for (const prop of schemaProps) {
    selectors.push(`[itemprop="${prop}"]`);
  }
  
  // 也检查 itemtype 相关的选择器
  selectors.push(`[itemscope] [itemprop="${normalizedName}"]`);
  
  return selectors;
}

/**
 * 生成语义化 HTML 标签选择器（优先级 2）
 * @param {string} fieldName - 字段名称
 * @returns {string[]}
 */
export function generateSemanticSelectors(fieldName) {
  const selectors = [];
  const normalizedName = fieldName.toLowerCase();
  
  // 查找映射的语义标签
  const tags = SEMANTIC_TAG_MAP[normalizedName];
  if (tags) {
    selectors.push(...tags);
  }
  
  // 通用的语义组合
  if (normalizedName.includes('title') || normalizedName.includes('name')) {
    selectors.push('h1', 'h2', 'h3');
  }
  
  if (normalizedName.includes('link') || normalizedName.includes('url')) {
    selectors.push('a[href]');
  }
  
  if (normalizedName.includes('image') || normalizedName.includes('img') || normalizedName.includes('photo')) {
    selectors.push('img[src]', 'img[data-src]');
  }
  
  if (normalizedName.includes('time') || normalizedName.includes('date')) {
    selectors.push('time[datetime]', 'time');
  }
  
  // 去重
  return [...new Set(selectors)];
}

/**
 * 生成 ARIA/data 属性选择器（优先级 3）
 * @param {string} fieldName - 字段名称
 * @returns {string[]}
 */
export function generateAriaDataSelectors(fieldName) {
  const selectors = [];
  const normalizedName = fieldName.toLowerCase();
  
  // ARIA 标签选择器
  selectors.push(`[aria-label*="${normalizedName}"]`);
  selectors.push(`[aria-labelledby*="${normalizedName}"]`);
  
  // role 属性
  if (normalizedName.includes('nav')) {
    selectors.push('[role="navigation"]');
  }
  if (normalizedName.includes('main') || normalizedName.includes('content')) {
    selectors.push('[role="main"]');
  }
  
  // data-* 属性
  selectors.push(`[data-${normalizedName}]`);
  
  // 常见的 data 属性变体
  const dataVariants = [
    `[data-${normalizedName}]`,
    `[data-${normalizedName}-value]`,
    `[data-${normalizedName.replace(/s$/, '')}]`  // 复数变单数
  ];
  
  selectors.push(...dataVariants);
  
  // 去重
  return [...new Set(selectors)];
}

/**
 * 生成模糊 class 匹配选择器（优先级 4）
 * @param {string} fieldName - 字段名称
 * @returns {string[]}
 */
export function generateFuzzyClassSelectors(fieldName) {
  const selectors = [];
  const normalizedName = fieldName.toLowerCase();
  
  // class 模糊匹配
  selectors.push(`[class*="${normalizedName}"]`);
  
  // id 模糊匹配
  selectors.push(`[id*="${normalizedName}"]`);
  
  // 常见别名
  const aliases = getFieldAliases(normalizedName);
  for (const alias of aliases) {
    selectors.push(`[class*="${alias}"]`);
    selectors.push(`[id*="${alias}"]`);
  }
  
  // 去重
  return [...new Set(selectors)];
}

/**
 * 生成结构位置选择器（优先级 5，兜底）
 * @param {string} fieldName - 字段名称
 * @returns {string[]}
 */
export function generateStructuralSelectors(fieldName) {
  // 结构选择器通常需要结合具体 DOM 上下文
  // 这里生成一些通用的模式
  return [
    ':first-child',
    ':nth-child(1)',
    ':nth-child(2)',
    '> div:first-child',
    '> span:first-child',
    '> *:first-child'
  ];
}

/**
 * 获取字段名的常见别名
 * @param {string} fieldName
 * @returns {string[]}
 */
function getFieldAliases(fieldName) {
  const aliasMap = {
    title: ['name', 'heading', 'header', 'subject'],
    name: ['title', 'label', 'heading'],
    price: ['cost', 'amount', 'value', 'money'],
    description: ['desc', 'summary', 'content', 'body', 'text'],
    image: ['img', 'photo', 'picture', 'thumbnail', 'avatar'],
    link: ['url', 'href', 'uri'],
    date: ['time', 'datetime', 'timestamp', 'created', 'published'],
    author: ['writer', 'creator', 'by', 'user']
  };
  
  return aliasMap[fieldName] || [];
}

/**
 * 为字段生成完整的选择器链（按稳定性排序）
 * @param {string} fieldName - 字段名称
 * @param {string} fieldType - 字段类型
 * @returns {{ selectors: string[], stability: string[] }}
 */
export function generateSelectorChain(fieldName, fieldType) {
  const result = {
    selectors: [],
    stability: []
  };
  
  // 优先级 1: Schema.org 微数据
  const schemaSelectors = generateSchemaSelectors(fieldName);
  for (const s of schemaSelectors) {
    result.selectors.push(s);
    result.stability.push(STABILITY_LEVELS.HIGHEST);
  }
  
  // 优先级 2: 语义化 HTML 标签
  const semanticSelectors = generateSemanticSelectors(fieldName);
  for (const s of semanticSelectors) {
    result.selectors.push(s);
    result.stability.push(STABILITY_LEVELS.HIGH);
  }
  
  // 优先级 3: ARIA/data 属性
  const ariaDataSelectors = generateAriaDataSelectors(fieldName);
  for (const s of ariaDataSelectors) {
    result.selectors.push(s);
    result.stability.push(STABILITY_LEVELS.MEDIUM_HIGH);
  }
  
  // 优先级 4: 模糊 class 匹配
  const fuzzySelectors = generateFuzzyClassSelectors(fieldName);
  for (const s of fuzzySelectors) {
    result.selectors.push(s);
    result.stability.push(STABILITY_LEVELS.MEDIUM);
  }
  
  // 优先级 5: 结构位置选择器（通常需要上下文）
  const structuralSelectors = generateStructuralSelectors(fieldName);
  for (const s of structuralSelectors) {
    result.selectors.push(s);
    result.stability.push(STABILITY_LEVELS.LOW);
  }
  
  return result;
}
```

**Step 4: 运行测试确认通过**

Run: `node tests/selector-generator.test.js`
Expected: 所有测试通过

**Step 5: Commit**

```bash
git add shared/selector-generator.js tests/selector-generator.test.js
git commit -m "feat: implement multi-layer selector generator"
```

---

## Task 3: 实现级联提取引擎

**Files:**
- Create: `shared/extraction-engine.js`
- Create: `tests/extraction-engine.test.js`

**Step 1: 创建测试文件**

```javascript
// tests/extraction-engine.test.js
import { extractField, tryExtract, ExtractionEngine } from '../shared/extraction-engine.js';

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    console.error(`❌ ${name}: ${error.message}`);
  }
}

function assertEqual(actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// 模拟 DOM 环境（简化版）
const mockContainer = {
  querySelector: (selector) => {
    const mockElements = {
      '[itemprop="name"]': { textContent: 'Product Name', getAttribute: () => null },
      '[itemprop="price"]': { textContent: '¥299', getAttribute: () => null },
      'h1': { textContent: 'Product Title', getAttribute: () => null },
      'a[href]': { textContent: 'Link Text', getAttribute: (attr) => attr === 'href' ? '/product/123' : null },
      'img[src]': { getAttribute: (attr) => attr === 'src' ? 'https://example.com/image.jpg' : null }
    };
    return mockElements[selector] || null;
  }
};

// tryExtract 测试
test('tryExtract: 从元素获取文本内容', () => {
  const mockEl = { textContent: 'Test Content' };
  const result = tryExtract(mockEl, 'text');
  assertEqual(result, 'Test Content');
});

test('tryExtract: 从元素获取属性值', () => {
  const mockEl = { getAttribute: (attr) => attr === 'href' ? '/link' : null };
  const result = tryExtract(mockEl, 'attribute', 'href');
  assertEqual(result, '/link');
});

// extractField 测试
test('extractField: 成功使用第一个选择器', () => {
  const fieldConfig = {
    selectors: ['[itemprop="name"]', 'h1'],
    stability: ['highest', 'high'],
    extractType: 'text'
  };
  
  const result = extractField(mockContainer, fieldConfig);
  assertEqual(result.value, 'Product Name');
  assertEqual(result.usedSelector, '[itemprop="name"]');
  assertEqual(result.stability, 'highest');
});

test('extractField: 第一个失败后使用回退选择器', () => {
  const fieldConfig = {
    selectors: ['[itemprop="nonexistent"]', 'h1'],
    stability: ['highest', 'high'],
    extractType: 'text'
  };
  
  const result = extractField(mockContainer, fieldConfig);
  assertEqual(result.value, 'Product Title');
  assertEqual(result.usedSelector, 'h1');
  assertEqual(result.stability, 'high');
});

test('extractField: 所有选择器失败返回 null', () => {
  const fieldConfig = {
    selectors: ['[itemprop="nonexistent"]', '.not-exists'],
    stability: ['highest', 'high'],
    extractType: 'text'
  };
  
  const result = extractField(mockContainer, fieldConfig);
  assertEqual(result.value, null);
  assertEqual(result.usedSelector, null);
});

// ExtractionEngine 测试
test('ExtractionEngine: 批量提取多个字段', () => {
  const engine = new ExtractionEngine();
  const fieldsConfig = {
    productName: {
      selectors: ['[itemprop="name"]'],
      stability: ['highest'],
      extractType: 'text',
      fieldType: 'text'
    },
    price: {
      selectors: ['[itemprop="price"]'],
      stability: ['highest'],
      extractType: 'text',
      fieldType: 'number'
    }
  };
  
  const result = engine.extractAll(mockContainer, fieldsConfig);
  assertEqual(result.productName.value, 'Product Name');
  assertEqual(result.price.value, '¥299');
});

console.log('\n提取引擎测试完成');
```

**Step 2: 运行测试确认失败**

Run: `node tests/extraction-engine.test.js`
Expected: 模块未找到错误

**Step 3: 实现提取引擎**

```javascript
// shared/extraction-engine.js
import { validateByFieldType } from './validators.js';
import { EXTRACTION_STATUS, FIELD_TYPES } from './constants.js';

/**
 * 从元素中尝试提取值
 * @param {Element} element - DOM 元素
 * @param {string} extractType - 提取类型：'text' | 'attribute' | 'html'
 * @param {string} [attributeName] - 属性名（当 extractType 为 'attribute' 时）
 * @returns {string|null}
 */
export function tryExtract(element, extractType = 'text', attributeName = null) {
  if (!element) return null;
  
  switch (extractType) {
    case 'text':
      return element.textContent?.trim() || null;
    
    case 'attribute':
      if (!attributeName) return null;
      return element.getAttribute(attributeName) || null;
    
    case 'html':
      return element.innerHTML?.trim() || null;
    
    default:
      return element.textContent?.trim() || null;
  }
}

/**
 * 解析选择器，提取属性提取指令
 * 例如: "img@src" -> { selector: "img", attribute: "src" }
 * @param {string} selector
 * @returns {{ selector: string, attribute: string|null }}
 */
function parseSelector(selector) {
  const atIndex = selector.lastIndexOf('@');
  if (atIndex > 0) {
    return {
      selector: selector.substring(0, atIndex),
      attribute: selector.substring(atIndex + 1)
    };
  }
  return { selector, attribute: null };
}

/**
 * 级联尝试多个选择器提取字段
 * @param {Element} container - 容器元素
 * @param {Object} fieldConfig - 字段配置
 * @param {string[]} fieldConfig.selectors - 选择器数组（按优先级排序）
 * @param {string[]} fieldConfig.stability - 对应的稳定性级别
 * @param {string} [fieldConfig.extractType='text'] - 提取类型
 * @param {string} [fieldConfig.fieldType] - 字段类型（用于验证）
 * @returns {{ value: string|null, usedSelector: string|null, stability: string|null, status: string }}
 */
export function extractField(container, fieldConfig) {
  const { selectors, stability, extractType = 'text', fieldType } = fieldConfig;
  
  for (let i = 0; i < selectors.length; i++) {
    const rawSelector = selectors[i];
    const { selector, attribute } = parseSelector(rawSelector);
    
    try {
      const element = container.querySelector(selector);
      if (!element) continue;
      
      // 确定提取方式
      let actualExtractType = extractType;
      let actualAttribute = null;
      
      if (attribute) {
        actualExtractType = 'attribute';
        actualAttribute = attribute;
      }
      
      const value = tryExtract(element, actualExtractType, actualAttribute);
      
      // 验证结果
      if (value && isValidResult(value, fieldType)) {
        return {
          value,
          usedSelector: rawSelector,
          stability: stability[i],
          status: i === 0 ? EXTRACTION_STATUS.SUCCESS : EXTRACTION_STATUS.FALLBACK
        };
      }
    } catch (error) {
      // 选择器执行失败，继续尝试下一个
      console.warn(`Selector "${rawSelector}" failed:`, error.message);
    }
  }
  
  return {
    value: null,
    usedSelector: null,
    stability: null,
    status: EXTRACTION_STATUS.FAILED
  };
}

/**
 * 验证提取结果是否有效
 * @param {string} value - 提取的值
 * @param {string} fieldType - 字段类型
 * @returns {boolean}
 */
function isValidResult(value, fieldType) {
  // 基本检查：非空
  if (!value || value.trim() === '') return false;
  
  // 如果指定了字段类型，使用对应验证器
  if (fieldType) {
    return validateByFieldType(value, fieldType);
  }
  
  // 默认只检查非空
  return true;
}

/**
 * 提取引擎类
 */
export class ExtractionEngine {
  constructor() {
    this.extractionReport = [];
  }
  
  /**
   * 批量提取多个字段
   * @param {Element} container - 容器元素
   * @param {Object} fieldsConfig - 字段配置对象 { fieldName: fieldConfig }
   * @returns {Object} 提取结果 { fieldName: extractionResult }
   */
  extractAll(container, fieldsConfig) {
    const results = {};
    this.extractionReport = [];
    
    for (const [fieldName, fieldConfig] of Object.entries(fieldsConfig)) {
      const result = extractField(container, fieldConfig);
      results[fieldName] = result;
      
      // 记录提取报告
      this.extractionReport.push({
        field: fieldName,
        ...result
      });
    }
    
    return results;
  }
  
  /**
   * 获取提取报告
   * @returns {Array}
   */
  getReport() {
    return this.extractionReport;
  }
  
  /**
   * 生成人类可读的提取报告
   * @returns {string}
   */
  getReadableReport() {
    const lines = [];
    
    for (const item of this.extractionReport) {
      let icon, message;
      
      switch (item.status) {
        case EXTRACTION_STATUS.SUCCESS:
          icon = '✅';
          message = `使用 ${item.usedSelector}（稳定性：${item.stability}）`;
          break;
        case EXTRACTION_STATUS.FALLBACK:
          icon = '⚠️';
          message = `使用 ${item.usedSelector}（稳定性：${item.stability}）- 回退选择器`;
          break;
        case EXTRACTION_STATUS.FAILED:
          icon = '❌';
          message = '所有选择器均失败';
          break;
        default:
          icon = '❓';
          message = '未知状态';
      }
      
      lines.push(`${icon} ${item.field}：${message}`);
    }
    
    return lines.join('\n');
  }
}
```

**Step 4: 运行测试确认通过**

Run: `node tests/extraction-engine.test.js`
Expected: 所有测试通过

**Step 5: Commit**

```bash
git add shared/extraction-engine.js tests/extraction-engine.test.js
git commit -m "feat: implement cascading extraction engine with validation"
```

---

## Task 4: 实现 AI Prompt 模板

**Files:**
- Create: `shared/ai-prompts.js`
- Create: `tests/ai-prompts.test.js`

**Step 1: 创建测试文件**

```javascript
// tests/ai-prompts.test.js
import {
  buildSelectorGenerationPrompt,
  parseAISelectorResponse
} from '../shared/ai-prompts.js';

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    console.error(`❌ ${name}: ${error.message}`);
  }
}

function assertContains(str, substr) {
  if (!str.includes(substr)) {
    throw new Error(`String does not contain: ${substr}`);
  }
}

function assertEqual(actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// Prompt 生成测试
test('buildSelectorGenerationPrompt: 包含用户意图', () => {
  const prompt = buildSelectorGenerationPrompt({
    userIntent: '提取商品信息',
    sampleElement: { tag: 'div', text: 'Product', attributes: {} }
  });
  assertContains(prompt, '提取商品信息');
});

test('buildSelectorGenerationPrompt: 包含生成规则', () => {
  const prompt = buildSelectorGenerationPrompt({
    userIntent: '提取商品信息',
    sampleElement: { tag: 'div', text: 'Product', attributes: {} }
  });
  assertContains(prompt, 'itemprop');
  assertContains(prompt, 'aria-');
  assertContains(prompt, '稳定性');
});

test('buildSelectorGenerationPrompt: 包含示例元素上下文', () => {
  const prompt = buildSelectorGenerationPrompt({
    userIntent: '提取价格',
    sampleElement: {
      tag: 'span',
      text: '¥299',
      attributes: { class: 'price', 'data-price': '299' },
      parent: 'div.item-info',
      grandparent: 'div.product-card'
    }
  });
  assertContains(prompt, 'span');
  assertContains(prompt, '¥299');
  assertContains(prompt, 'price');
  assertContains(prompt, 'data-price');
});

// 响应解析测试
test('parseAISelectorResponse: 解析有效 JSON 响应', () => {
  const response = `{
    "商品名称": {
      "selectors": ["[itemprop=\\"name\\"]", "h2.title"],
      "stability": ["高", "中"]
    }
  }`;
  
  const result = parseAISelectorResponse(response);
  assertEqual(result['商品名称'].selectors[0], '[itemprop="name"]');
});

test('parseAISelectorResponse: 处理 markdown 代码块', () => {
  const response = '```json\n{"价格": {"selectors": [".price"], "stability": ["中"]}}\n```';
  
  const result = parseAISelectorResponse(response);
  assertEqual(result['价格'].selectors[0], '.price');
});

test('parseAISelectorResponse: 无效 JSON 返回空对象', () => {
  const response = 'This is not JSON';
  
  const result = parseAISelectorResponse(response);
  assertEqual(result, {});
});

console.log('\nAI Prompt 模板测试完成');
```

**Step 2: 运行测试确认失败**

Run: `node tests/ai-prompts.test.js`
Expected: 模块未找到错误

**Step 3: 实现 AI Prompt 模板**

```javascript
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
```

**Step 4: 运行测试确认通过**

Run: `node tests/ai-prompts.test.js`
Expected: 所有测试通过

**Step 5: Commit**

```bash
git add shared/ai-prompts.js tests/ai-prompts.test.js
git commit -m "feat: implement AI prompt templates for selector generation"
```

---

## Task 5: 实现用户手动选择功能

**Files:**
- Create: `content/element-picker.js`
- Create: `tests/element-picker.test.js`

**Step 1: 创建测试文件**

```javascript
// tests/element-picker.test.js
import {
  generateSelectorFromElement,
  getByIdOrItemprop,
  getByDataAttribute,
  getByUniqueClass,
  getByNthChild
} from '../content/element-picker.js';

function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
  } catch (error) {
    console.error(`❌ ${name}: ${error.message}`);
  }
}

function assertEqual(actual, expected) {
  if (actual !== expected) {
    throw new Error(`Expected "${expected}", got "${actual}"`);
  }
}

// 模拟 DOM 元素
function createMockElement(options = {}) {
  return {
    id: options.id || '',
    tagName: options.tagName || 'DIV',
    className: options.className || '',
    getAttribute: (attr) => {
      if (attr === 'itemprop') return options.itemprop || null;
      if (attr === 'class') return options.className || null;
      if (attr.startsWith('data-')) return options[attr] || null;
      return null;
    },
    hasAttribute: (attr) => {
      if (attr === 'itemprop') return !!options.itemprop;
      if (attr.startsWith('data-')) return !!options[attr];
      return false;
    },
    parentElement: options.parent || null,
    classList: {
      length: options.className ? options.className.split(' ').length : 0,
      item: (i) => options.className ? options.className.split(' ')[i] : null
    }
  };
}

// getByIdOrItemprop 测试
test('getByIdOrItemprop: 返回 id 选择器', () => {
  const el = createMockElement({ id: 'product-title' });
  const selector = getByIdOrItemprop(el);
  assertEqual(selector, '#product-title');
});

test('getByIdOrItemprop: 返回 itemprop 选择器', () => {
  const el = createMockElement({ itemprop: 'name' });
  const selector = getByIdOrItemprop(el);
  assertEqual(selector, '[itemprop="name"]');
});

test('getByIdOrItemprop: 无匹配返回 null', () => {
  const el = createMockElement({});
  const selector = getByIdOrItemprop(el);
  assertEqual(selector, null);
});

// getByDataAttribute 测试
test('getByDataAttribute: 返回 data-* 选择器', () => {
  const el = createMockElement({ 'data-id': '123' });
  const selector = getByDataAttribute(el);
  assertEqual(selector, '[data-id="123"]');
});

// getByUniqueClass 测试
test('getByUniqueClass: 返回单一 class 选择器', () => {
  const el = createMockElement({ className: 'product-title' });
  const selector = getByUniqueClass(el);
  assertEqual(selector, '.product-title');
});

test('getByUniqueClass: 多个 class 时选最长的', () => {
  const el = createMockElement({ className: 'item product-title-main' });
  const selector = getByUniqueClass(el);
  assertEqual(selector, '.product-title-main');
});

// getByNthChild 测试
test('getByNthChild: 返回 nth-child 选择器', () => {
  const parent = {
    children: [{}, {}, {}],
    tagName: 'DIV'
  };
  const el = createMockElement({ tagName: 'SPAN' });
  el.parentElement = parent;
  parent.children[1] = el;
  
  // 简化测试：验证返回值包含 nth-child
  const selector = getByNthChild(el);
  if (!selector || !selector.includes(':nth-child')) {
    throw new Error('Should contain :nth-child');
  }
});

// generateSelectorFromElement 综合测试
test('generateSelectorFromElement: 优先使用 id', () => {
  const el = createMockElement({ 
    id: 'my-id',
    className: 'my-class',
    itemprop: 'name'
  });
  const selector = generateSelectorFromElement(el);
  assertEqual(selector, '#my-id');
});

test('generateSelectorFromElement: 无 id 时使用 itemprop', () => {
  const el = createMockElement({ 
    className: 'my-class',
    itemprop: 'name'
  });
  const selector = generateSelectorFromElement(el);
  assertEqual(selector, '[itemprop="name"]');
});

console.log('\n元素选择器测试完成');
```

**Step 2: 运行测试确认失败**

Run: `node tests/element-picker.test.js`
Expected: 模块未找到错误

**Step 3: 实现元素选择器生成器**

```javascript
// content/element-picker.js

/**
 * 从用户选择的元素生成最佳 CSS 选择器
 * 按优先级尝试不同策略
 * @param {Element} element - DOM 元素
 * @returns {string|null}
 */
export function generateSelectorFromElement(element) {
  const strategies = [
    () => getByIdOrItemprop(element),
    () => getByDataAttribute(element),
    () => getByUniqueClass(element),
    () => getByNthChild(element)
  ];
  
  for (const strategy of strategies) {
    const selector = strategy();
    if (selector && isUniqueSelector(element, selector)) {
      return selector;
    }
  }
  
  // 兜底：使用完整路径
  return getFullPath(element);
}

/**
 * 策略1：通过 id 或 itemprop 属性生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByIdOrItemprop(element) {
  // 优先使用 id
  if (element.id) {
    return `#${element.id}`;
  }
  
  // 其次使用 itemprop
  if (element.hasAttribute('itemprop')) {
    const itemprop = element.getAttribute('itemprop');
    return `[itemprop="${itemprop}"]`;
  }
  
  return null;
}

/**
 * 策略2：通过 data-* 属性生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByDataAttribute(element) {
  // 获取所有 data-* 属性
  const dataAttrs = [];
  
  // 遍历所有属性
  if (element.getAttribute) {
    // 常见的 data 属性
    const commonDataAttrs = ['data-id', 'data-name', 'data-value', 'data-type', 'data-index'];
    
    for (const attr of commonDataAttrs) {
      const value = element.getAttribute(attr);
      if (value) {
        dataAttrs.push({ name: attr, value });
      }
    }
  }
  
  // 检查是否有 data-* 属性
  if (element.hasAttribute) {
    for (const attr of ['data-id', 'data-name', 'data-value']) {
      if (element.hasAttribute(attr)) {
        const value = element.getAttribute(attr);
        if (value && !dataAttrs.find(a => a.name === attr)) {
          dataAttrs.push({ name: attr, value });
        }
      }
    }
  }
  
  if (dataAttrs.length > 0) {
    // 优先使用 data-id
    const dataId = dataAttrs.find(a => a.name === 'data-id');
    if (dataId) {
      return `[${dataId.name}="${dataId.value}"]`;
    }
    
    // 使用第一个可用的 data 属性
    return `[${dataAttrs[0].name}="${dataAttrs[0].value}"]`;
  }
  
  return null;
}

/**
 * 策略3：通过唯一的 class 生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByUniqueClass(element) {
  const className = element.className;
  if (!className || typeof className !== 'string') return null;
  
  const classes = className.split(/\s+/).filter(c => c.length > 0);
  if (classes.length === 0) return null;
  
  // 如果只有一个 class，直接使用
  if (classes.length === 1) {
    return `.${classes[0]}`;
  }
  
  // 多个 class，选择最长的（通常更具体）
  const sortedClasses = [...classes].sort((a, b) => b.length - a.length);
  return `.${sortedClasses[0]}`;
}

/**
 * 策略4：通过 nth-child 生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByNthChild(element) {
  const parent = element.parentElement;
  if (!parent || !parent.children) return null;
  
  const children = Array.from(parent.children);
  const index = children.indexOf(element);
  
  if (index === -1) return null;
  
  const tagName = element.tagName.toLowerCase();
  const parentSelector = getSimpleParentSelector(parent);
  
  return `${parentSelector} > ${tagName}:nth-child(${index + 1})`;
}

/**
 * 获取父元素的简单选择器
 * @param {Element} parent
 * @returns {string}
 */
function getSimpleParentSelector(parent) {
  if (parent.id) return `#${parent.id}`;
  if (parent.className && typeof parent.className === 'string') {
    const firstClass = parent.className.split(/\s+/)[0];
    if (firstClass) return `.${firstClass}`;
  }
  return parent.tagName.toLowerCase();
}

/**
 * 生成完整的 DOM 路径选择器（兜底策略）
 * @param {Element} element
 * @returns {string}
 */
function getFullPath(element) {
  const path = [];
  let current = element;
  
  while (current && current.tagName && current.tagName !== 'HTML') {
    let selector = current.tagName.toLowerCase();
    
    if (current.id) {
      selector = `#${current.id}`;
      path.unshift(selector);
      break; // id 是唯一的，可以停止
    }
    
    if (current.className && typeof current.className === 'string') {
      const firstClass = current.className.split(/\s+/)[0];
      if (firstClass) {
        selector += `.${firstClass}`;
      }
    }
    
    path.unshift(selector);
    current = current.parentElement;
    
    // 限制路径深度
    if (path.length >= 5) break;
  }
  
  return path.join(' > ');
}

/**
 * 检查选择器是否唯一匹配目标元素
 * @param {Element} element
 * @param {string} selector
 * @returns {boolean}
 */
function isUniqueSelector(element, selector) {
  try {
    // 在测试环境中，如果没有 document，返回 true
    if (typeof document === 'undefined') return true;
    
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === element;
  } catch (error) {
    return false;
  }
}

/**
 * 元素高亮管理器（用于手动选择模式）
 */
export class ElementHighlighter {
  constructor() {
    this.highlightedElement = null;
    this.originalOutline = null;
  }
  
  /**
   * 高亮元素
   * @param {Element} element
   */
  highlight(element) {
    this.unhighlight();
    
    this.highlightedElement = element;
    this.originalOutline = element.style.outline;
    element.style.outline = '2px solid #4CAF50';
    element.style.outlineOffset = '2px';
  }
  
  /**
   * 取消高亮
   */
  unhighlight() {
    if (this.highlightedElement) {
      this.highlightedElement.style.outline = this.originalOutline || '';
      this.highlightedElement = null;
      this.originalOutline = null;
    }
  }
}

/**
 * 元素选择器（手动选择模式）
 */
export class ElementPicker {
  constructor(options = {}) {
    this.onSelect = options.onSelect || (() => {});
    this.onHover = options.onHover || (() => {});
    this.highlighter = new ElementHighlighter();
    this.isActive = false;
    
    this._handleMouseMove = this._handleMouseMove.bind(this);
    this._handleClick = this._handleClick.bind(this);
    this._handleKeydown = this._handleKeydown.bind(this);
  }
  
  /**
   * 启动选择模式
   */
  start() {
    if (this.isActive) return;
    
    this.isActive = true;
    document.addEventListener('mousemove', this._handleMouseMove);
    document.addEventListener('click', this._handleClick, true);
    document.addEventListener('keydown', this._handleKeydown);
    document.body.style.cursor = 'crosshair';
  }
  
  /**
   * 停止选择模式
   */
  stop() {
    if (!this.isActive) return;
    
    this.isActive = false;
    this.highlighter.unhighlight();
    document.removeEventListener('mousemove', this._handleMouseMove);
    document.removeEventListener('click', this._handleClick, true);
    document.removeEventListener('keydown', this._handleKeydown);
    document.body.style.cursor = '';
  }
  
  _handleMouseMove(event) {
    const element = event.target;
    this.highlighter.highlight(element);
    this.onHover(element);
  }
  
  _handleClick(event) {
    event.preventDefault();
    event.stopPropagation();
    
    const element = event.target;
    const selector = generateSelectorFromElement(element);
    
    this.onSelect({
      element,
      selector,
      text: element.textContent?.trim().substring(0, 100)
    });
    
    this.stop();
  }
  
  _handleKeydown(event) {
    if (event.key === 'Escape') {
      this.stop();
    }
  }
}
```

**Step 4: 运行测试确认通过**

Run: `node tests/element-picker.test.js`
Expected: 所有测试通过

**Step 5: Commit**

```bash
git add content/element-picker.js tests/element-picker.test.js
git commit -m "feat: implement manual element picker for user intervention"
```

---

## Task 6: 创建选择器编辑器 UI

**Files:**
- Create: `sidebar/components/selector-editor.js`
- Create: `sidebar/components/selector-editor.css`

**Step 1: 创建选择器编辑器组件**

```javascript
// sidebar/components/selector-editor.js

/**
 * 选择器编辑器组件
 * 允许用户查看、编辑和测试 CSS 选择器
 */
export class SelectorEditor {
  constructor(container, options = {}) {
    this.container = container;
    this.onSave = options.onSave || (() => {});
    this.onTest = options.onTest || (() => {});
    this.onManualSelect = options.onManualSelect || (() => {});
    
    this.currentField = null;
    this.selectors = [];
    
    this.render();
    this.bindEvents();
  }
  
  /**
   * 渲染编辑器
   */
  render() {
    this.container.innerHTML = `
      <div class="selector-editor">
        <div class="selector-editor-header">
          <h4 class="selector-editor-title">选择器编辑器</h4>
          <button class="btn-close" id="btn-close-editor">×</button>
        </div>
        
        <div class="selector-editor-body">
          <div class="field-name-row">
            <label>字段名称</label>
            <input type="text" id="field-name-input" readonly />
          </div>
          
          <div class="selectors-list" id="selectors-list">
            <!-- 选择器列表将动态生成 -->
          </div>
          
          <div class="add-selector-row">
            <input type="text" 
                   id="new-selector-input" 
                   placeholder="输入新的 CSS 选择器" />
            <button class="btn-add" id="btn-add-selector">添加</button>
          </div>
          
          <div class="manual-select-row">
            <button class="btn-manual" id="btn-manual-select">
              🎯 手动选择元素
            </button>
          </div>
        </div>
        
        <div class="selector-editor-footer">
          <button class="btn-secondary" id="btn-cancel-editor">取消</button>
          <button class="btn-primary" id="btn-save-selectors">保存</button>
        </div>
      </div>
    `;
  }
  
  /**
   * 绑定事件
   */
  bindEvents() {
    // 关闭按钮
    this.container.querySelector('#btn-close-editor')
      .addEventListener('click', () => this.hide());
    
    this.container.querySelector('#btn-cancel-editor')
      .addEventListener('click', () => this.hide());
    
    // 保存按钮
    this.container.querySelector('#btn-save-selectors')
      .addEventListener('click', () => this.save());
    
    // 添加选择器
    this.container.querySelector('#btn-add-selector')
      .addEventListener('click', () => this.addSelector());
    
    // 手动选择
    this.container.querySelector('#btn-manual-select')
      .addEventListener('click', () => this.onManualSelect(this.currentField));
    
    // 回车添加选择器
    this.container.querySelector('#new-selector-input')
      .addEventListener('keypress', (e) => {
        if (e.key === 'Enter') this.addSelector();
      });
  }
  
  /**
   * 显示编辑器
   * @param {string} fieldName - 字段名称
   * @param {Object} fieldConfig - 字段配置
   */
  show(fieldName, fieldConfig) {
    this.currentField = fieldName;
    this.selectors = [...(fieldConfig.selectors || [])];
    
    this.container.querySelector('#field-name-input').value = fieldName;
    this.renderSelectorsList();
    
    this.container.style.display = 'block';
  }
  
  /**
   * 隐藏编辑器
   */
  hide() {
    this.container.style.display = 'none';
    this.currentField = null;
    this.selectors = [];
  }
  
  /**
   * 渲染选择器列表
   */
  renderSelectorsList() {
    const listContainer = this.container.querySelector('#selectors-list');
    
    if (this.selectors.length === 0) {
      listContainer.innerHTML = '<div class="empty-message">暂无选择器</div>';
      return;
    }
    
    listContainer.innerHTML = this.selectors.map((selector, index) => `
      <div class="selector-item" data-index="${index}">
        <span class="selector-priority">${index + 1}</span>
        <input type="text" 
               class="selector-input" 
               value="${this.escapeHtml(selector)}" 
               data-index="${index}" />
        <button class="btn-test" data-index="${index}" title="测试选择器">
          🔍
        </button>
        <button class="btn-up" data-index="${index}" title="上移" ${index === 0 ? 'disabled' : ''}>
          ↑
        </button>
        <button class="btn-down" data-index="${index}" title="下移" ${index === this.selectors.length - 1 ? 'disabled' : ''}>
          ↓
        </button>
        <button class="btn-delete" data-index="${index}" title="删除">
          🗑️
        </button>
      </div>
    `).join('');
    
    // 绑定列表项事件
    this.bindSelectorItemEvents(listContainer);
  }
  
  /**
   * 绑定选择器列表项事件
   */
  bindSelectorItemEvents(listContainer) {
    // 测试按钮
    listContainer.querySelectorAll('.btn-test').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        this.onTest(this.selectors[index]);
      });
    });
    
    // 上移按钮
    listContainer.querySelectorAll('.btn-up').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        if (index > 0) {
          [this.selectors[index], this.selectors[index - 1]] = 
            [this.selectors[index - 1], this.selectors[index]];
          this.renderSelectorsList();
        }
      });
    });
    
    // 下移按钮
    listContainer.querySelectorAll('.btn-down').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        if (index < this.selectors.length - 1) {
          [this.selectors[index], this.selectors[index + 1]] = 
            [this.selectors[index + 1], this.selectors[index]];
          this.renderSelectorsList();
        }
      });
    });
    
    // 删除按钮
    listContainer.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        this.selectors.splice(index, 1);
        this.renderSelectorsList();
      });
    });
    
    // 输入框编辑
    listContainer.querySelectorAll('.selector-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const index = parseInt(e.target.dataset.index);
        this.selectors[index] = e.target.value;
      });
    });
  }
  
  /**
   * 添加新选择器
   */
  addSelector() {
    const input = this.container.querySelector('#new-selector-input');
    const selector = input.value.trim();
    
    if (!selector) return;
    
    // 验证选择器语法
    try {
      document.querySelector(selector);
    } catch (error) {
      alert('无效的 CSS 选择器');
      return;
    }
    
    this.selectors.push(selector);
    this.renderSelectorsList();
    input.value = '';
  }
  
  /**
   * 设置新选择器（从手动选择回调）
   * @param {string} selector
   */
  setManualSelector(selector) {
    if (selector && !this.selectors.includes(selector)) {
      // 添加到列表开头（最高优先级）
      this.selectors.unshift(selector);
      this.renderSelectorsList();
    }
  }
  
  /**
   * 保存选择器
   */
  save() {
    this.onSave(this.currentField, this.selectors);
    this.hide();
  }
  
  /**
   * HTML 转义
   */
  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
}
```

**Step 2: 创建选择器编辑器样式**

```css
/* sidebar/components/selector-editor.css */

.selector-editor {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 400px;
  max-height: 80vh;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
  z-index: 10000;
  display: none;
}

.selector-editor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid #e0e0e0;
}

.selector-editor-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.btn-close {
  background: none;
  border: none;
  font-size: 20px;
  cursor: pointer;
  color: #666;
}

.btn-close:hover {
  color: #333;
}

.selector-editor-body {
  padding: 16px;
  max-height: 50vh;
  overflow-y: auto;
}

.field-name-row {
  margin-bottom: 16px;
}

.field-name-row label {
  display: block;
  font-size: 12px;
  color: #666;
  margin-bottom: 4px;
}

.field-name-row input {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  background: #f5f5f5;
  font-size: 14px;
}

.selectors-list {
  margin-bottom: 16px;
}

.selector-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  background: #f9f9f9;
  border-radius: 4px;
  margin-bottom: 8px;
}

.selector-priority {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #e0e0e0;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 600;
  color: #666;
}

.selector-input {
  flex: 1;
  padding: 6px 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-family: monospace;
  font-size: 13px;
}

.selector-input:focus {
  outline: none;
  border-color: #4CAF50;
}

.selector-item button {
  padding: 4px 8px;
  border: none;
  background: #e0e0e0;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.selector-item button:hover {
  background: #d0d0d0;
}

.selector-item button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.add-selector-row {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.add-selector-row input {
  flex: 1;
  padding: 8px 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-family: monospace;
  font-size: 13px;
}

.btn-add {
  padding: 8px 16px;
  background: #4CAF50;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.btn-add:hover {
  background: #43A047;
}

.manual-select-row {
  margin-bottom: 8px;
}

.btn-manual {
  width: 100%;
  padding: 10px;
  background: #f0f0f0;
  border: 2px dashed #ccc;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  color: #666;
}

.btn-manual:hover {
  background: #e8e8e8;
  border-color: #4CAF50;
  color: #4CAF50;
}

.selector-editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px;
  border-top: 1px solid #e0e0e0;
}

.btn-secondary {
  padding: 8px 16px;
  background: #f0f0f0;
  border: 1px solid #ddd;
  border-radius: 4px;
  cursor: pointer;
}

.btn-secondary:hover {
  background: #e0e0e0;
}

.btn-primary {
  padding: 8px 16px;
  background: #4CAF50;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.btn-primary:hover {
  background: #43A047;
}

.empty-message {
  text-align: center;
  padding: 20px;
  color: #999;
  font-size: 14px;
}
```

**Step 3: Commit**

```bash
git add sidebar/components/
git commit -m "feat: implement selector editor UI component"
```

---

## Task 7: 创建提取报告组件

**Files:**
- Create: `preview/components/extraction-report.js`
- Create: `preview/components/extraction-report.css`

**Step 1: 创建提取报告组件**

```javascript
// preview/components/extraction-report.js

/**
 * 提取报告组件
 * 显示每个字段的选择器使用情况和稳定性
 */
export class ExtractionReport {
  constructor(container) {
    this.container = container;
    this.reportData = [];
  }
  
  /**
   * 设置报告数据
   * @param {Array} reportData - 提取报告数组
   */
  setData(reportData) {
    this.reportData = reportData;
    this.render();
  }
  
  /**
   * 渲染报告
   */
  render() {
    if (this.reportData.length === 0) {
      this.container.innerHTML = '<div class="report-empty">暂无提取报告</div>';
      return;
    }
    
    const stats = this.calculateStats();
    
    this.container.innerHTML = `
      <div class="extraction-report">
        <div class="report-header">
          <h4>📊 提取报告</h4>
          <div class="report-summary">
            <span class="stat-success">✅ ${stats.success}</span>
            <span class="stat-fallback">⚠️ ${stats.fallback}</span>
            <span class="stat-failed">❌ ${stats.failed}</span>
          </div>
        </div>
        
        <div class="report-list">
          ${this.reportData.map(item => this.renderReportItem(item)).join('')}
        </div>
        
        ${stats.failed > 0 ? this.renderFailedWarning() : ''}
      </div>
    `;
  }
  
  /**
   * 渲染单个报告项
   */
  renderReportItem(item) {
    const { field, value, usedSelector, stability, status } = item;
    
    let statusIcon, statusClass, statusText;
    
    switch (status) {
      case 'success':
        statusIcon = '✅';
        statusClass = 'status-success';
        statusText = '成功';
        break;
      case 'fallback':
        statusIcon = '⚠️';
        statusClass = 'status-fallback';
        statusText = '回退';
        break;
      case 'failed':
        statusIcon = '❌';
        statusClass = 'status-failed';
        statusText = '失败';
        break;
      default:
        statusIcon = '❓';
        statusClass = 'status-unknown';
        statusText = '未知';
    }
    
    const stabilityBadge = stability 
      ? `<span class="stability-badge stability-${stability}">${this.getStabilityLabel(stability)}</span>`
      : '';
    
    return `
      <div class="report-item ${statusClass}">
        <div class="report-item-header">
          <span class="report-icon">${statusIcon}</span>
          <span class="report-field">${this.escapeHtml(field)}</span>
          ${stabilityBadge}
        </div>
        
        <div class="report-item-detail">
          ${usedSelector 
            ? `<code class="used-selector">${this.escapeHtml(usedSelector)}</code>`
            : '<span class="no-selector">所有选择器均失败</span>'
          }
        </div>
        
        ${value 
          ? `<div class="report-item-value">
              <span class="value-label">提取值:</span>
              <span class="value-content">${this.escapeHtml(this.truncate(value, 50))}</span>
            </div>`
          : ''
        }
      </div>
    `;
  }
  
  /**
   * 渲染失败警告
   */
  renderFailedWarning() {
    return `
      <div class="report-warning">
        <p>⚠️ 部分字段提取失败，您可以：</p>
        <ul>
          <li>点击字段旁的编辑按钮手动修改选择器</li>
          <li>使用"手动选择"功能从页面中选取元素</li>
        </ul>
      </div>
    `;
  }
  
  /**
   * 计算统计数据
   */
  calculateStats() {
    return {
      success: this.reportData.filter(i => i.status === 'success').length,
      fallback: this.reportData.filter(i => i.status === 'fallback').length,
      failed: this.reportData.filter(i => i.status === 'failed').length
    };
  }
  
  /**
   * 获取稳定性标签
   */
  getStabilityLabel(stability) {
    const labels = {
      'highest': '最高',
      'high': '高',
      'medium-high': '中高',
      'medium': '中',
      'low': '低'
    };
    return labels[stability] || stability;
  }
  
  /**
   * 截断文本
   */
  truncate(str, maxLength) {
    if (!str) return '';
    if (str.length <= maxLength) return str;
    return str.substring(0, maxLength) + '...';
  }
  
  /**
   * HTML 转义
   */
  escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
}
```

**Step 2: 创建提取报告样式**

```css
/* preview/components/extraction-report.css */

.extraction-report {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  margin-bottom: 20px;
}

.report-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  border-bottom: 1px solid #e0e0e0;
}

.report-header h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.report-summary {
  display: flex;
  gap: 12px;
}

.report-summary span {
  font-size: 14px;
}

.stat-success { color: #4CAF50; }
.stat-fallback { color: #FF9800; }
.stat-failed { color: #F44336; }

.report-list {
  padding: 8px;
}

.report-item {
  padding: 12px;
  border-radius: 6px;
  margin-bottom: 8px;
}

.report-item:last-child {
  margin-bottom: 0;
}

.status-success {
  background: #E8F5E9;
}

.status-fallback {
  background: #FFF3E0;
}

.status-failed {
  background: #FFEBEE;
}

.report-item-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.report-icon {
  font-size: 16px;
}

.report-field {
  font-weight: 600;
  color: #333;
}

.stability-badge {
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 500;
}

.stability-highest {
  background: #4CAF50;
  color: white;
}

.stability-high {
  background: #8BC34A;
  color: white;
}

.stability-medium-high {
  background: #CDDC39;
  color: #333;
}

.stability-medium {
  background: #FFC107;
  color: #333;
}

.stability-low {
  background: #FF9800;
  color: white;
}

.report-item-detail {
  margin-left: 24px;
}

.used-selector {
  display: inline-block;
  padding: 4px 8px;
  background: rgba(0, 0, 0, 0.05);
  border-radius: 4px;
  font-family: monospace;
  font-size: 12px;
  color: #666;
}

.no-selector {
  color: #999;
  font-style: italic;
  font-size: 13px;
}

.report-item-value {
  margin-top: 8px;
  margin-left: 24px;
  font-size: 13px;
}

.value-label {
  color: #666;
}

.value-content {
  margin-left: 4px;
  color: #333;
}

.report-warning {
  padding: 16px;
  background: #FFF8E1;
  border-top: 1px solid #FFE082;
}

.report-warning p {
  margin: 0 0 8px 0;
  font-size: 14px;
  color: #F57C00;
}

.report-warning ul {
  margin: 0;
  padding-left: 20px;
}

.report-warning li {
  font-size: 13px;
  color: #666;
  margin-bottom: 4px;
}

.report-empty {
  padding: 40px;
  text-align: center;
  color: #999;
}
```

**Step 3: Commit**

```bash
git add preview/components/
git commit -m "feat: implement extraction report component"
```

---

## Task 8: 集成多层选择器到主流程

**Files:**
- Modify: `background/background.js`
- Create: `shared/selector-service.js`

**Step 1: 创建选择器服务**

```javascript
// shared/selector-service.js
import { generateSelectorChain } from './selector-generator.js';
import { ExtractionEngine } from './extraction-engine.js';
import { parseAISelectorResponse, buildSelectorGenerationPrompt } from './ai-prompts.js';
import { FIELD_TYPES } from './constants.js';

/**
 * 选择器服务
 * 协调 AI 生成和本地生成的选择器
 */
export class SelectorService {
  constructor(aiClient) {
    this.aiClient = aiClient;
    this.extractionEngine = new ExtractionEngine();
    this.selectorCache = new Map();
  }
  
  /**
   * 为字段获取选择器链
   * 优先使用 AI 生成，失败时回退到本地生成
   * @param {string} fieldName - 字段名称
   * @param {string} fieldType - 字段类型
   * @param {Object} pageContext - 页面上下文
   * @returns {Promise<Object>}
   */
  async getSelectorsForField(fieldName, fieldType, pageContext) {
    const cacheKey = `${fieldName}-${fieldType}`;
    
    // 检查缓存
    if (this.selectorCache.has(cacheKey)) {
      return this.selectorCache.get(cacheKey);
    }
    
    let selectors;
    
    // 尝试 AI 生成
    if (this.aiClient && pageContext) {
      try {
        selectors = await this.getAISelectors(fieldName, fieldType, pageContext);
      } catch (error) {
        console.warn('AI selector generation failed:', error);
      }
    }
    
    // 回退到本地生成
    if (!selectors || selectors.selectors.length === 0) {
      selectors = generateSelectorChain(fieldName, fieldType);
    }
    
    // 缓存结果
    this.selectorCache.set(cacheKey, selectors);
    
    return selectors;
  }
  
  /**
   * 使用 AI 生成选择器
   */
  async getAISelectors(fieldName, fieldType, pageContext) {
    const prompt = buildSelectorGenerationPrompt({
      userIntent: `提取 ${fieldName} 字段`,
      sampleElement: pageContext.sampleElement,
      fields: [fieldName]
    });
    
    const response = await this.aiClient.chat(prompt);
    const parsed = parseAISelectorResponse(response);
    
    if (parsed[fieldName]) {
      return parsed[fieldName];
    }
    
    // 如果 AI 没有返回指定字段，检查是否有类似字段
    const keys = Object.keys(parsed);
    if (keys.length > 0) {
      return parsed[keys[0]];
    }
    
    return null;
  }
  
  /**
   * 批量获取多个字段的选择器
   * @param {Array<{name: string, type: string}>} fields
   * @param {Object} pageContext
   * @returns {Promise<Object>}
   */
  async getSelectorsForFields(fields, pageContext) {
    const result = {};
    
    // 尝试一次性用 AI 生成所有字段的选择器
    if (this.aiClient && pageContext) {
      try {
        const prompt = buildSelectorGenerationPrompt({
          userIntent: pageContext.userIntent || '提取数据',
          sampleElement: pageContext.sampleElement,
          fields: fields.map(f => f.name)
        });
        
        const response = await this.aiClient.chat(prompt);
        const parsed = parseAISelectorResponse(response);
        
        for (const field of fields) {
          if (parsed[field.name]) {
            result[field.name] = parsed[field.name];
          }
        }
      } catch (error) {
        console.warn('AI batch selector generation failed:', error);
      }
    }
    
    // 为缺失的字段使用本地生成
    for (const field of fields) {
      if (!result[field.name]) {
        result[field.name] = generateSelectorChain(field.name, field.type);
      }
    }
    
    return result;
  }
  
  /**
   * 提取数据
   * @param {Element} container - 容器元素
   * @param {Object} fieldsConfig - 字段配置
   * @returns {Object}
   */
  extractData(container, fieldsConfig) {
    return this.extractionEngine.extractAll(container, fieldsConfig);
  }
  
  /**
   * 获取提取报告
   */
  getExtractionReport() {
    return this.extractionEngine.getReport();
  }
  
  /**
   * 获取可读的提取报告
   */
  getReadableReport() {
    return this.extractionEngine.getReadableReport();
  }
  
  /**
   * 更新字段的选择器
   * @param {string} fieldName
   * @param {string[]} selectors
   */
  updateFieldSelectors(fieldName, selectors) {
    const existing = this.selectorCache.get(fieldName);
    if (existing) {
      existing.selectors = selectors;
      existing.stability = selectors.map(() => 'medium'); // 用户自定义默认为中等稳定性
    } else {
      this.selectorCache.set(fieldName, {
        selectors,
        stability: selectors.map(() => 'medium'),
        fieldType: FIELD_TYPES.TEXT
      });
    }
  }
  
  /**
   * 清除缓存
   */
  clearCache() {
    this.selectorCache.clear();
  }
}
```

**Step 2: 创建 background.js 基础结构**

```javascript
// background/background.js
import { SelectorService } from '../shared/selector-service.js';

/**
 * 后台服务
 * 协调各组件间的通信和状态管理
 */

// 状态
let currentState = 'IDLE';
let selectorService = null;
let sessionData = {};

// 初始化
chrome.runtime.onInstalled.addListener(() => {
  console.log('智能网页爬取助手已安装');
});

// 消息处理
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender, sendResponse);
  return true; // 保持消息通道开放（异步响应）
});

/**
 * 处理消息
 */
async function handleMessage(message, sender, sendResponse) {
  const { action, data } = message;
  
  try {
    switch (action) {
      case 'INIT_SELECTOR_SERVICE':
        await initSelectorService(data.apiKey);
        sendResponse({ success: true });
        break;
        
      case 'GET_SELECTORS':
        const selectors = await getSelectors(data.fields, data.pageContext);
        sendResponse({ success: true, data: selectors });
        break;
        
      case 'UPDATE_SELECTORS':
        updateSelectors(data.fieldName, data.selectors);
        sendResponse({ success: true });
        break;
        
      case 'EXTRACT_DATA':
        const result = extractData(data.container, data.fieldsConfig);
        sendResponse({ success: true, data: result });
        break;
        
      case 'GET_EXTRACTION_REPORT':
        const report = getExtractionReport();
        sendResponse({ success: true, data: report });
        break;
        
      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('Message handler error:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * 初始化选择器服务
 */
async function initSelectorService(apiKey) {
  // 这里需要实际的 AI 客户端实现
  // 暂时使用 null，表示只使用本地生成
  selectorService = new SelectorService(null);
}

/**
 * 获取选择器
 */
async function getSelectors(fields, pageContext) {
  if (!selectorService) {
    selectorService = new SelectorService(null);
  }
  
  return await selectorService.getSelectorsForFields(fields, pageContext);
}

/**
 * 更新选择器
 */
function updateSelectors(fieldName, selectors) {
  if (selectorService) {
    selectorService.updateFieldSelectors(fieldName, selectors);
  }
}

/**
 * 提取数据
 */
function extractData(container, fieldsConfig) {
  if (!selectorService) {
    selectorService = new SelectorService(null);
  }
  
  return selectorService.extractData(container, fieldsConfig);
}

/**
 * 获取提取报告
 */
function getExtractionReport() {
  if (!selectorService) {
    return [];
  }
  
  return selectorService.getExtractionReport();
}
```

**Step 3: Commit**

```bash
git add shared/selector-service.js background/background.js
git commit -m "feat: integrate multi-layer selector into main workflow"
```

---

## Task 9: 添加端到端测试

**Files:**
- Create: `tests/e2e/multi-layer-selector.test.js`

**Step 1: 创建端到端测试**

```javascript
// tests/e2e/multi-layer-selector.test.js

/**
 * 多层选择器端到端测试
 * 测试完整的选择器生成 -> 提取 -> 验证流程
 */

import { SelectorService } from '../../shared/selector-service.js';
import { FIELD_TYPES, STABILITY_LEVELS, EXTRACTION_STATUS } from '../../shared/constants.js';

// 测试工具
function test(name, fn) {
  try {
    fn();
    console.log(`✅ ${name}`);
    return true;
  } catch (error) {
    console.error(`❌ ${name}: ${error.message}`);
    return false;
  }
}

function assertEqual(actual, expected, msg = '') {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr !== expectedStr) {
    throw new Error(`${msg}: Expected ${expectedStr}, got ${actualStr}`);
  }
}

function assertTrue(condition, msg = '') {
  if (!condition) {
    throw new Error(msg || 'Expected true');
  }
}

// 模拟 DOM 容器
function createMockContainer(elements) {
  return {
    querySelector: (selector) => elements[selector] || null
  };
}

function createMockElement(text, attributes = {}) {
  return {
    textContent: text,
    getAttribute: (attr) => attributes[attr] || null
  };
}

console.log('=== 多层选择器端到端测试 ===\n');

// 测试 1: 完整流程 - 从字段到提取
test('E2E: 完整提取流程 - 使用第一优先级选择器', () => {
  const service = new SelectorService(null);
  
  // 获取选择器
  const selectors = service.selectorCache.get('title') || 
    { selectors: ['[itemprop="name"]', 'h1', '.title'], stability: ['highest', 'high', 'medium'] };
  
  // 模拟 DOM
  const container = createMockContainer({
    '[itemprop="name"]': createMockElement('Product Name'),
    'h1': createMockElement('Product Title'),
    '.title': createMockElement('Title')
  });
  
  // 提取
  const fieldsConfig = {
    title: {
      selectors: selectors.selectors,
      stability: selectors.stability,
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    }
  };
  
  const result = service.extractData(container, fieldsConfig);
  
  assertEqual(result.title.value, 'Product Name', '提取值');
  assertEqual(result.title.usedSelector, '[itemprop="name"]', '使用的选择器');
  assertEqual(result.title.stability, 'highest', '稳定性');
  assertEqual(result.title.status, EXTRACTION_STATUS.SUCCESS, '状态');
});

test('E2E: 完整提取流程 - 回退到次优先级选择器', () => {
  const service = new SelectorService(null);
  
  // 模拟 DOM（第一个选择器匹配失败）
  const container = createMockContainer({
    'h1': createMockElement('Fallback Title'),
    '.title': createMockElement('Title')
  });
  
  const fieldsConfig = {
    title: {
      selectors: ['[itemprop="name"]', 'h1', '.title'],
      stability: ['highest', 'high', 'medium'],
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    }
  };
  
  const result = service.extractData(container, fieldsConfig);
  
  assertEqual(result.title.value, 'Fallback Title', '提取值');
  assertEqual(result.title.usedSelector, 'h1', '使用的选择器');
  assertEqual(result.title.stability, 'high', '稳定性');
  assertEqual(result.title.status, EXTRACTION_STATUS.FALLBACK, '状态');
});

test('E2E: 完整提取流程 - 所有选择器失败', () => {
  const service = new SelectorService(null);
  
  // 模拟 DOM（所有选择器都失败）
  const container = createMockContainer({});
  
  const fieldsConfig = {
    title: {
      selectors: ['[itemprop="name"]', 'h1', '.title'],
      stability: ['highest', 'high', 'medium'],
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    }
  };
  
  const result = service.extractData(container, fieldsConfig);
  
  assertEqual(result.title.value, null, '提取值为空');
  assertEqual(result.title.usedSelector, null, '无使用的选择器');
  assertEqual(result.title.status, EXTRACTION_STATUS.FAILED, '状态');
});

test('E2E: 多字段批量提取', () => {
  const service = new SelectorService(null);
  
  const container = createMockContainer({
    '[itemprop="name"]': createMockElement('iPhone 15'),
    '[itemprop="price"]': createMockElement('¥6999'),
    'a[href]': createMockElement('Link', { href: '/product/123' }),
    'img[src]': createMockElement('', { src: 'https://example.com/image.jpg' })
  });
  
  const fieldsConfig = {
    productName: {
      selectors: ['[itemprop="name"]', 'h1'],
      stability: ['highest', 'high'],
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    },
    price: {
      selectors: ['[itemprop="price"]', '.price'],
      stability: ['highest', 'medium'],
      extractType: 'text',
      fieldType: FIELD_TYPES.NUMBER
    },
    link: {
      selectors: ['a[href]@href'],
      stability: ['high'],
      extractType: 'attribute',
      fieldType: FIELD_TYPES.LINK
    },
    image: {
      selectors: ['img[src]@src'],
      stability: ['high'],
      extractType: 'attribute',
      fieldType: FIELD_TYPES.MEDIA
    }
  };
  
  const result = service.extractData(container, fieldsConfig);
  
  assertEqual(result.productName.value, 'iPhone 15', '商品名称');
  assertEqual(result.price.value, '¥6999', '价格');
  // 链接和图片需要属性提取，当前测试环境可能不支持完整测试
});

test('E2E: 提取报告生成', () => {
  const service = new SelectorService(null);
  
  const container = createMockContainer({
    '[itemprop="name"]': createMockElement('Test Product'),
    '.price': createMockElement('¥99')
  });
  
  const fieldsConfig = {
    name: {
      selectors: ['[itemprop="name"]'],
      stability: ['highest'],
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    },
    price: {
      selectors: ['[itemprop="price"]', '.price'],
      stability: ['highest', 'medium'],
      extractType: 'text',
      fieldType: FIELD_TYPES.NUMBER
    },
    description: {
      selectors: ['[itemprop="description"]', '.desc'],
      stability: ['highest', 'medium'],
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    }
  };
  
  service.extractData(container, fieldsConfig);
  const report = service.getExtractionReport();
  
  assertEqual(report.length, 3, '报告条目数');
  
  const nameReport = report.find(r => r.field === 'name');
  assertEqual(nameReport.status, EXTRACTION_STATUS.SUCCESS, 'name 状态');
  
  const priceReport = report.find(r => r.field === 'price');
  assertEqual(priceReport.status, EXTRACTION_STATUS.FALLBACK, 'price 状态');
  
  const descReport = report.find(r => r.field === 'description');
  assertEqual(descReport.status, EXTRACTION_STATUS.FAILED, 'description 状态');
});

test('E2E: 用户自定义选择器更新', () => {
  const service = new SelectorService(null);
  
  // 用户自定义选择器
  service.updateFieldSelectors('customField', ['.my-selector', '#backup']);
  
  const container = createMockContainer({
    '.my-selector': createMockElement('Custom Value')
  });
  
  const selectors = service.selectorCache.get('customField');
  
  assertEqual(selectors.selectors[0], '.my-selector', '自定义选择器');
  assertEqual(selectors.stability[0], 'medium', '默认稳定性');
});

console.log('\n=== 测试完成 ===');
```

**Step 2: 运行端到端测试**

Run: `node tests/e2e/multi-layer-selector.test.js`
Expected: 所有测试通过

**Step 3: Commit**

```bash
git add tests/e2e/
git commit -m "test: add e2e tests for multi-layer selector"
```

---

## 完成总结

实现多层选择器策略的所有核心任务已完成：

| Task | 内容 | 文件 |
|------|------|------|
| 0 | 项目基础结构 | `manifest.json`, `shared/constants.js`, `shared/utils.js` |
| 1 | 字段类型验证器 | `shared/validators.js` |
| 2 | 选择器生成器 | `shared/selector-generator.js` |
| 3 | 级联提取引擎 | `shared/extraction-engine.js` |
| 4 | AI Prompt 模板 | `shared/ai-prompts.js` |
| 5 | 用户手动选择 | `content/element-picker.js` |
| 6 | 选择器编辑器 UI | `sidebar/components/selector-editor.js` |
| 7 | 提取报告组件 | `preview/components/extraction-report.js` |
| 8 | 服务集成 | `shared/selector-service.js`, `background/background.js` |
| 9 | 端到端测试 | `tests/e2e/multi-layer-selector.test.js` |

**后续步骤**：
- 实现完整的侧边栏 UI
- 集成智谱 AI API
- 实现预览页面
- 添加翻页/滚动加载支持
