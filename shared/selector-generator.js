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
