// 选择器稳定性级别
export const STABILITY_LEVELS = {
  HIGHEST: 'highest',  // Schema.org 微数据
  HIGH: 'high',        // 语义化 HTML 标签
  MEDIUM_HIGH: 'medium-high',  // ARIA/data 属性
  MEDIUM: 'medium',    // 模糊 class 匹配
  LOW: 'low'           // 结构位置选择器
};

// 选择器优先级层次
export const SELECTOR_PRIORITY = {
  1: { name: 'Schema.org 微数据', stability: STABILITY_LEVELS.HIGHEST },
  2: { name: '语义化 HTML 标签', stability: STABILITY_LEVELS.HIGH },
  3: { name: 'ARIA/data 属性', stability: STABILITY_LEVELS.MEDIUM_HIGH },
  4: { name: '模糊 class 匹配', stability: STABILITY_LEVELS.MEDIUM },
  5: { name: '结构位置选择器', stability: STABILITY_LEVELS.LOW }
};

// 字段类型
export const FIELD_TYPES = {
  TEXT: 'text',        // 标题、名称、描述
  NUMBER: 'number',    // 任何数字数据
  LINK: 'link',        // URL、跳转地址
  MEDIA: 'media',      // 图片、视频
  TIME: 'time',        // 日期、时间戳
  IDENTIFIER: 'identifier'  // ID、编号
};

// 提取状态
export const EXTRACTION_STATUS = {
  SUCCESS: 'success',
  FALLBACK: 'fallback',
  FAILED: 'failed'
};
