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
