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
