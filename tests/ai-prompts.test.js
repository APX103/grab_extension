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
