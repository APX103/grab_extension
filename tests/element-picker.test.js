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
