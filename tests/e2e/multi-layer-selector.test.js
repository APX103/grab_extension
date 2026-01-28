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
    }
  };
  
  const result = service.extractData(container, fieldsConfig);
  
  assertEqual(result.productName.value, 'iPhone 15', '商品名称');
  assertEqual(result.price.value, '¥6999', '价格');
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

test('E2E: 可读报告生成', () => {
  const service = new SelectorService(null);
  
  const container = createMockContainer({
    '[itemprop="name"]': createMockElement('Test Product')
  });
  
  const fieldsConfig = {
    name: {
      selectors: ['[itemprop="name"]'],
      stability: ['highest'],
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    },
    missing: {
      selectors: ['.not-exist'],
      stability: ['low'],
      extractType: 'text',
      fieldType: FIELD_TYPES.TEXT
    }
  };
  
  service.extractData(container, fieldsConfig);
  const readableReport = service.getReadableReport();
  
  assertTrue(readableReport.includes('✅'), '包含成功标记');
  assertTrue(readableReport.includes('❌'), '包含失败标记');
  assertTrue(readableReport.includes('name'), '包含字段名');
});

console.log('\n=== 测试完成 ===');
