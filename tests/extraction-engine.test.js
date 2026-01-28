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
