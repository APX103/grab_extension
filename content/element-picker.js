// content/element-picker.js

/**
 * 从用户选择的元素生成最佳 CSS 选择器
 * 按优先级尝试不同策略
 * @param {Element} element - DOM 元素
 * @returns {string|null}
 */
export function generateSelectorFromElement(element) {
  const strategies = [
    () => getByIdOrItemprop(element),
    () => getByDataAttribute(element),
    () => getByUniqueClass(element),
    () => getByNthChild(element)
  ];
  
  for (const strategy of strategies) {
    const selector = strategy();
    if (selector && isUniqueSelector(element, selector)) {
      return selector;
    }
  }
  
  // 兜底：使用完整路径
  return getFullPath(element);
}

/**
 * 策略1：通过 id 或 itemprop 属性生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByIdOrItemprop(element) {
  // 优先使用 id
  if (element.id) {
    return `#${element.id}`;
  }
  
  // 其次使用 itemprop
  if (element.hasAttribute('itemprop')) {
    const itemprop = element.getAttribute('itemprop');
    return `[itemprop="${itemprop}"]`;
  }
  
  return null;
}

/**
 * 策略2：通过 data-* 属性生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByDataAttribute(element) {
  // 获取所有 data-* 属性
  const dataAttrs = [];
  
  // 遍历所有属性
  if (element.getAttribute) {
    // 常见的 data 属性
    const commonDataAttrs = ['data-id', 'data-name', 'data-value', 'data-type', 'data-index'];
    
    for (const attr of commonDataAttrs) {
      const value = element.getAttribute(attr);
      if (value) {
        dataAttrs.push({ name: attr, value });
      }
    }
  }
  
  // 检查是否有 data-* 属性
  if (element.hasAttribute) {
    for (const attr of ['data-id', 'data-name', 'data-value']) {
      if (element.hasAttribute(attr)) {
        const value = element.getAttribute(attr);
        if (value && !dataAttrs.find(a => a.name === attr)) {
          dataAttrs.push({ name: attr, value });
        }
      }
    }
  }
  
  if (dataAttrs.length > 0) {
    // 优先使用 data-id
    const dataId = dataAttrs.find(a => a.name === 'data-id');
    if (dataId) {
      return `[${dataId.name}="${dataId.value}"]`;
    }
    
    // 使用第一个可用的 data 属性
    return `[${dataAttrs[0].name}="${dataAttrs[0].value}"]`;
  }
  
  return null;
}

/**
 * 策略3：通过唯一的 class 生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByUniqueClass(element) {
  const className = element.className;
  if (!className || typeof className !== 'string') return null;
  
  const classes = className.split(/\s+/).filter(c => c.length > 0);
  if (classes.length === 0) return null;
  
  // 如果只有一个 class，直接使用
  if (classes.length === 1) {
    return `.${classes[0]}`;
  }
  
  // 多个 class，选择最长的（通常更具体）
  const sortedClasses = [...classes].sort((a, b) => b.length - a.length);
  return `.${sortedClasses[0]}`;
}

/**
 * 策略4：通过 nth-child 生成选择器
 * @param {Element} element
 * @returns {string|null}
 */
export function getByNthChild(element) {
  const parent = element.parentElement;
  if (!parent || !parent.children) return null;
  
  const children = Array.from(parent.children);
  const index = children.indexOf(element);
  
  if (index === -1) return null;
  
  const tagName = element.tagName.toLowerCase();
  const parentSelector = getSimpleParentSelector(parent);
  
  return `${parentSelector} > ${tagName}:nth-child(${index + 1})`;
}

/**
 * 获取父元素的简单选择器
 * @param {Element} parent
 * @returns {string}
 */
function getSimpleParentSelector(parent) {
  if (parent.id) return `#${parent.id}`;
  if (parent.className && typeof parent.className === 'string') {
    const firstClass = parent.className.split(/\s+/)[0];
    if (firstClass) return `.${firstClass}`;
  }
  return parent.tagName.toLowerCase();
}

/**
 * 生成完整的 DOM 路径选择器（兜底策略）
 * @param {Element} element
 * @returns {string}
 */
function getFullPath(element) {
  const path = [];
  let current = element;
  
  while (current && current.tagName && current.tagName !== 'HTML') {
    let selector = current.tagName.toLowerCase();
    
    if (current.id) {
      selector = `#${current.id}`;
      path.unshift(selector);
      break; // id 是唯一的，可以停止
    }
    
    if (current.className && typeof current.className === 'string') {
      const firstClass = current.className.split(/\s+/)[0];
      if (firstClass) {
        selector += `.${firstClass}`;
      }
    }
    
    path.unshift(selector);
    current = current.parentElement;
    
    // 限制路径深度
    if (path.length >= 5) break;
  }
  
  return path.join(' > ');
}

/**
 * 检查选择器是否唯一匹配目标元素
 * @param {Element} element
 * @param {string} selector
 * @returns {boolean}
 */
function isUniqueSelector(element, selector) {
  try {
    // 在测试环境中，如果没有 document，返回 true
    if (typeof document === 'undefined') return true;
    
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0] === element;
  } catch (error) {
    return false;
  }
}

/**
 * 元素高亮管理器（用于手动选择模式）
 */
export class ElementHighlighter {
  constructor() {
    this.highlightedElement = null;
    this.originalOutline = null;
  }
  
  /**
   * 高亮元素
   * @param {Element} element
   */
  highlight(element) {
    this.unhighlight();
    
    this.highlightedElement = element;
    this.originalOutline = element.style.outline;
    element.style.outline = '2px solid #4CAF50';
    element.style.outlineOffset = '2px';
  }
  
  /**
   * 取消高亮
   */
  unhighlight() {
    if (this.highlightedElement) {
      this.highlightedElement.style.outline = this.originalOutline || '';
      this.highlightedElement = null;
      this.originalOutline = null;
    }
  }
}

/**
 * 元素选择器（手动选择模式）
 */
export class ElementPicker {
  constructor(options = {}) {
    this.onSelect = options.onSelect || (() => {});
    this.onHover = options.onHover || (() => {});
    this.highlighter = new ElementHighlighter();
    this.isActive = false;
    
    this._handleMouseMove = this._handleMouseMove.bind(this);
    this._handleClick = this._handleClick.bind(this);
    this._handleKeydown = this._handleKeydown.bind(this);
  }
  
  /**
   * 启动选择模式
   */
  start() {
    if (this.isActive) return;
    
    this.isActive = true;
    document.addEventListener('mousemove', this._handleMouseMove);
    document.addEventListener('click', this._handleClick, true);
    document.addEventListener('keydown', this._handleKeydown);
    document.body.style.cursor = 'crosshair';
  }
  
  /**
   * 停止选择模式
   */
  stop() {
    if (!this.isActive) return;
    
    this.isActive = false;
    this.highlighter.unhighlight();
    document.removeEventListener('mousemove', this._handleMouseMove);
    document.removeEventListener('click', this._handleClick, true);
    document.removeEventListener('keydown', this._handleKeydown);
    document.body.style.cursor = '';
  }
  
  _handleMouseMove(event) {
    const element = event.target;
    this.highlighter.highlight(element);
    this.onHover(element);
  }
  
  _handleClick(event) {
    event.preventDefault();
    event.stopPropagation();
    
    const element = event.target;
    const selector = generateSelectorFromElement(element);
    
    this.onSelect({
      element,
      selector,
      text: element.textContent?.trim().substring(0, 100)
    });
    
    this.stop();
  }
  
  _handleKeydown(event) {
    if (event.key === 'Escape') {
      this.stop();
    }
  }
}
