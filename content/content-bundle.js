// content/content-bundle.js
// Content Script 打包版本 - 不使用 ES 模块导入
// 注意：这是合并后的文件，用于 Chrome 扩展加载

(function() {
  'use strict';

  // ==================== element-picker.js ====================
  
  /**
   * 从用户选择的元素生成最佳 CSS 选择器
   */
  function generateSelectorFromElement(element) {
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
    
    return getFullPath(element);
  }

  function getByIdOrItemprop(element) {
    if (element.id) {
      return `#${element.id}`;
    }
    if (element.hasAttribute && element.hasAttribute('itemprop')) {
      const itemprop = element.getAttribute('itemprop');
      return `[itemprop="${itemprop}"]`;
    }
    return null;
  }

  function getByDataAttribute(element) {
    const commonDataAttrs = ['data-id', 'data-name', 'data-value', 'data-type', 'data-index'];
    
    for (const attr of commonDataAttrs) {
      if (element.hasAttribute && element.hasAttribute(attr)) {
        const value = element.getAttribute(attr);
        if (value) {
          return `[${attr}="${value}"]`;
        }
      }
    }
    return null;
  }

  function getByUniqueClass(element) {
    const className = element.className;
    if (!className || typeof className !== 'string') return null;
    
    const classes = className.split(/\s+/).filter(c => c.length > 0);
    if (classes.length === 0) return null;
    
    if (classes.length === 1) {
      return `.${classes[0]}`;
    }
    
    const sortedClasses = [...classes].sort((a, b) => b.length - a.length);
    return `.${sortedClasses[0]}`;
  }

  function getByNthChild(element) {
    const parent = element.parentElement;
    if (!parent || !parent.children) return null;
    
    const children = Array.from(parent.children);
    const index = children.indexOf(element);
    
    if (index === -1) return null;
    
    const tagName = element.tagName.toLowerCase();
    const parentSelector = getSimpleParentSelector(parent);
    
    return `${parentSelector} > ${tagName}:nth-child(${index + 1})`;
  }

  function getSimpleParentSelector(parent) {
    if (parent.id) return `#${parent.id}`;
    if (parent.className && typeof parent.className === 'string') {
      const firstClass = parent.className.split(/\s+/)[0];
      if (firstClass) return `.${firstClass}`;
    }
    return parent.tagName.toLowerCase();
  }

  function getFullPath(element) {
    const path = [];
    let current = element;
    
    while (current && current.tagName && current.tagName !== 'HTML') {
      let selector = current.tagName.toLowerCase();
      
      if (current.id) {
        selector = `#${current.id}`;
        path.unshift(selector);
        break;
      }
      
      if (current.className && typeof current.className === 'string') {
        const firstClass = current.className.split(/\s+/)[0];
        if (firstClass) {
          selector += `.${firstClass}`;
        }
      }
      
      path.unshift(selector);
      current = current.parentElement;
      
      if (path.length >= 5) break;
    }
    
    return path.join(' > ');
  }

  function isUniqueSelector(element, selector) {
    try {
      const matches = document.querySelectorAll(selector);
      return matches.length === 1 && matches[0] === element;
    } catch (error) {
      return false;
    }
  }

  /**
   * 元素高亮管理器
   */
  class ElementHighlighter {
    constructor() {
      this.highlightedElement = null;
      this.originalOutline = null;
      this.originalOutlineOffset = null;
    }
    
    highlight(element) {
      this.unhighlight();
      
      this.highlightedElement = element;
      this.originalOutline = element.style.outline;
      this.originalOutlineOffset = element.style.outlineOffset;
      element.style.outline = '2px solid #4CAF50';
      element.style.outlineOffset = '2px';
    }
    
    unhighlight() {
      if (this.highlightedElement) {
        this.highlightedElement.style.outline = this.originalOutline || '';
        this.highlightedElement.style.outlineOffset = this.originalOutlineOffset || '';
        this.highlightedElement = null;
        this.originalOutline = null;
        this.originalOutlineOffset = null;
      }
    }
  }

  /**
   * 元素选择器
   */
  class ElementPicker {
    constructor(options = {}) {
      this.onSelect = options.onSelect || (() => {});
      this.onHover = options.onHover || (() => {});
      this.highlighter = new ElementHighlighter();
      this.isActive = false;
      
      this._handleMouseMove = this._handleMouseMove.bind(this);
      this._handleClick = this._handleClick.bind(this);
      this._handleKeydown = this._handleKeydown.bind(this);
    }
    
    start() {
      if (this.isActive) return;
      
      this.isActive = true;
      document.addEventListener('mousemove', this._handleMouseMove);
      document.addEventListener('click', this._handleClick, true);
      document.addEventListener('keydown', this._handleKeydown);
      document.body.style.cursor = 'crosshair';
    }
    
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

  // ==================== Content Script 主逻辑 ====================

  let elementPicker = null;
  let highlighter = null;
  let pendingCallback = null;

  function init() {
    highlighter = new ElementHighlighter();
    
    chrome.runtime.onMessage.addListener(handleMessage);
    
    console.log('智能网页爬取助手 - Content Script 已加载');
  }

  function handleMessage(message, sender, sendResponse) {
    const { action, data } = message;
    
    try {
      switch (action) {
        case 'START_ELEMENT_PICKER':
          startElementPicker(sendResponse);
          return true; // 异步响应
          
        case 'STOP_ELEMENT_PICKER':
          stopElementPicker();
          sendResponse({ success: true });
          break;
          
        case 'HIGHLIGHT_ELEMENT':
          highlightElement(data.selector);
          sendResponse({ success: true });
          break;
          
        case 'CLEAR_HIGHLIGHT':
          clearHighlight();
          sendResponse({ success: true });
          break;
          
        case 'TEST_SELECTOR':
          const result = testSelector(data.selector);
          sendResponse({ success: true, data: result });
          break;
          
        case 'EXTRACT_DATA':
          const extracted = extractData(data.containerSelector, data.fieldsConfig);
          sendResponse({ success: true, data: extracted });
          break;
          
        case 'GET_PAGE_INFO':
          const pageInfo = getPageInfo();
          sendResponse({ success: true, data: pageInfo });
          break;
          
        case 'GET_ELEMENT_CONTEXT':
          const context = getElementContext(data.selector);
          sendResponse({ success: true, data: context });
          break;
        
        case 'ANALYZE_DOM_STRUCTURE':
          const domAnalysis = analyzeDOMStructure();
          sendResponse({ success: true, data: domAnalysis });
          break;
          
        default:
          sendResponse({ success: false, error: 'Unknown action' });
      }
    } catch (error) {
      console.error('Content script error:', error);
      sendResponse({ success: false, error: error.message });
    }
    
    return false;
  }

  function startElementPicker(sendResponse) {
    if (elementPicker) {
      elementPicker.stop();
    }
    
    elementPicker = new ElementPicker({
      onSelect: (result) => {
        sendResponse({ success: true, data: result });
      }
    });
    
    elementPicker.start();
  }

  function stopElementPicker() {
    if (elementPicker) {
      elementPicker.stop();
      elementPicker = null;
    }
  }

  function highlightElement(selector) {
    try {
      const element = document.querySelector(selector);
      if (element) {
        highlighter.highlight(element);
      }
    } catch (error) {
      console.warn('Failed to highlight element:', error);
    }
  }

  function clearHighlight() {
    highlighter.unhighlight();
  }

  function testSelector(selector) {
    try {
      const elements = document.querySelectorAll(selector);
      return {
        valid: true,
        count: elements.length,
        firstText: elements[0]?.textContent?.trim().substring(0, 100) || null
      };
    } catch (error) {
      return {
        valid: false,
        count: 0,
        error: error.message
      };
    }
  }

  function extractData(containerSelector, fieldsConfig) {
    const containers = containerSelector 
      ? document.querySelectorAll(containerSelector)
      : [document.body];
    
    const results = [];
    
    for (const container of containers) {
      const row = {};
      
      for (const [fieldName, config] of Object.entries(fieldsConfig)) {
        const { selectors, extractType = 'text' } = config;
        
        for (const selector of selectors) {
          try {
            // 处理 selector@attribute 格式
            let actualSelector = selector;
            let attrName = null;
            
            if (selector.includes('@')) {
              const parts = selector.split('@');
              actualSelector = parts[0];
              attrName = parts[1];
            }
            
            const element = container.querySelector(actualSelector);
            if (element) {
              let value;
              if (attrName) {
                value = element.getAttribute(attrName);
              } else {
                value = element.textContent?.trim();
              }
              
              if (value) {
                row[fieldName] = value;
                break;
              }
            }
          } catch (e) {
            // 继续尝试下一个选择器
          }
        }
        
        if (!row[fieldName]) {
          row[fieldName] = null;
        }
      }
      
      results.push(row);
    }
    
    return results;
  }

  function getPageInfo() {
    return {
      url: window.location.href,
      title: document.title,
      domain: window.location.hostname
    };
  }

  function getElementContext(selector) {
    try {
      const element = document.querySelector(selector);
      if (!element) return null;
      
      const attributes = {};
      for (const attr of element.attributes) {
        attributes[attr.name] = attr.value;
      }
      
      return {
        tag: element.tagName.toLowerCase(),
        text: element.textContent?.trim().substring(0, 200),
        attributes,
        parent: element.parentElement?.tagName.toLowerCase() + 
                (element.parentElement?.className ? '.' + element.parentElement.className.split(' ')[0] : ''),
        grandparent: element.parentElement?.parentElement?.tagName.toLowerCase() +
                     (element.parentElement?.parentElement?.className ? '.' + element.parentElement.parentElement.className.split(' ')[0] : '')
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * 分析 DOM 结构，找出可能的数据列表
   */
  function analyzeDOMStructure() {
    const lists = [];
    
    // 常见列表容器选择器
    const listSelectors = [
      'ul > li',
      'ol > li',
      '[class*="list"] > [class*="item"]',
      '[class*="grid"] > [class*="item"]',
      '[class*="card"]',
      '[class*="product"]',
      '[class*="article"]',
      '[class*="post"]',
      'table tbody tr',
      '[role="listitem"]',
      '[itemtype*="schema.org"]'
    ];
    
    // 查找重复元素模式
    const allElements = document.body.querySelectorAll('*');
    const classGroups = {};
    
    allElements.forEach(el => {
      if (el.className && typeof el.className === 'string') {
        const classes = el.className.split(/\s+/).filter(c => c.length > 2);
        classes.forEach(cls => {
          if (!classGroups[cls]) {
            classGroups[cls] = [];
          }
          classGroups[cls].push(el);
        });
      }
    });
    
    // 找出重复出现的元素组
    for (const [cls, elements] of Object.entries(classGroups)) {
      if (elements.length >= 3 && elements.length <= 200) {
        // 验证是否是兄弟元素或相似结构
        const firstParent = elements[0].parentElement;
        const allSameParent = elements.every(el => el.parentElement === firstParent);
        
        if (allSameParent || elements.length >= 5) {
          const sampleFields = extractSampleFields(elements[0]);
          lists.push({
            selector: `.${cls}`,
            count: elements.length,
            sampleFields,
            confidence: allSameParent ? 0.9 : 0.7
          });
        }
      }
    }
    
    // 尝试预定义选择器
    listSelectors.forEach(selector => {
      try {
        const items = document.querySelectorAll(selector);
        if (items.length >= 3 && items.length <= 200) {
          const exists = lists.some(l => l.count === items.length);
          if (!exists) {
            const sampleFields = extractSampleFields(items[0]);
            lists.push({
              selector,
              count: items.length,
              sampleFields,
              confidence: 0.8
            });
          }
        }
      } catch (e) {}
    });
    
    // 按置信度和数量排序
    lists.sort((a, b) => {
      const scoreA = a.confidence * Math.min(a.count / 10, 1);
      const scoreB = b.confidence * Math.min(b.count / 10, 1);
      return scoreB - scoreA;
    });
    
    return {
      lists: lists.slice(0, 10),
      pageInfo: {
        title: document.title,
        url: window.location.href,
        hasSchemaOrg: !!document.querySelector('[itemtype*="schema.org"]'),
        hasMicrodata: !!document.querySelector('[itemprop]')
      }
    };
  }
  
  /**
   * 从元素中提取示例字段
   */
  function extractSampleFields(element) {
    if (!element) return [];
    
    const fields = [];
    
    // 检查标题
    const heading = element.querySelector('h1, h2, h3, h4, h5, h6, [class*="title"], [class*="name"]');
    if (heading) {
      fields.push({
        name: '标题',
        type: 'text',
        selector: getSimpleSelector(heading, element),
        sample: heading.textContent?.trim().substring(0, 50)
      });
    }
    
    // 检查链接
    const link = element.querySelector('a[href]');
    if (link) {
      fields.push({
        name: '链接',
        type: 'link',
        selector: 'a[href]',
        sample: link.href
      });
    }
    
    // 检查图片
    const img = element.querySelector('img[src], img[data-src]');
    if (img) {
      fields.push({
        name: '图片',
        type: 'media',
        selector: 'img',
        sample: img.src || img.dataset.src
      });
    }
    
    // 检查价格
    const price = element.querySelector('[class*="price"], [class*="cost"], [class*="amount"]');
    if (price) {
      fields.push({
        name: '价格',
        type: 'number',
        selector: getSimpleSelector(price, element),
        sample: price.textContent?.trim()
      });
    }
    
    // 检查时间
    const time = element.querySelector('time, [class*="date"], [class*="time"]');
    if (time) {
      fields.push({
        name: '时间',
        type: 'time',
        selector: getSimpleSelector(time, element),
        sample: time.textContent?.trim() || time.getAttribute('datetime')
      });
    }
    
    // 检查描述
    const desc = element.querySelector('[class*="desc"], [class*="summary"], [class*="content"], p');
    if (desc && !fields.some(f => f.name === '描述')) {
      fields.push({
        name: '描述',
        type: 'text',
        selector: getSimpleSelector(desc, element),
        sample: desc.textContent?.trim().substring(0, 100)
      });
    }
    
    // 检查 Schema.org 属性
    const schemaProps = element.querySelectorAll('[itemprop]');
    schemaProps.forEach(el => {
      const propName = el.getAttribute('itemprop');
      if (propName && !fields.some(f => f.selector.includes(propName))) {
        fields.push({
          name: propName,
          type: 'text',
          selector: `[itemprop="${propName}"]`,
          sample: el.textContent?.trim().substring(0, 50)
        });
      }
    });
    
    return fields.slice(0, 8);
  }
  
  /**
   * 获取相对于容器的简单选择器
   */
  function getSimpleSelector(element, container) {
    // 优先使用 class
    if (element.className && typeof element.className === 'string') {
      const classes = element.className.split(/\s+/).filter(c => c.length > 2);
      if (classes.length > 0) {
        // 选最长的 class
        const bestClass = classes.sort((a, b) => b.length - a.length)[0];
        return `.${bestClass}`;
      }
    }
    
    // 使用标签
    return element.tagName.toLowerCase();
  }

  // 启动
  init();

})();
