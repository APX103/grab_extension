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
