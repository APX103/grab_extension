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
