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
