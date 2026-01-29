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
        case 'PING':
          // 用于检测 content script 是否已加载
          sendResponse({ success: true, message: 'pong' });
          break;
        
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
        
        case 'SCROLL_PAGE':
          scrollPage(data);
          sendResponse({ success: true });
          break;
        
        case 'GO_TO_NEXT_PAGE':
          const navResult = goToNextPage(data);
          sendResponse({ success: true, data: navResult });
          break;
        
        case 'CLICK_LOAD_MORE':
          const loadMoreResult = clickLoadMore(data);
          sendResponse({ success: true, data: loadMoreResult });
          break;
        
        case 'DETECT_PAGINATION':
          const paginationInfo = detectPagination();
          sendResponse({ success: true, data: paginationInfo });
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
    
    console.log('[ExtractData] containerSelector:', containerSelector, 'found:', containers.length);
    console.log('[ExtractData] fieldsConfig:', JSON.stringify(fieldsConfig, null, 2));
    
    // 如果没有容器，直接返回
    if (containers.length === 0) {
      console.warn('[ExtractData] No containers found!');
      return [];
    }
    
    const firstContainer = containers[0];
    console.log('[ExtractData] First container tag:', firstContainer.tagName);
    console.log('[ExtractData] First container class:', firstContainer.className);
    
    // 智能选择器映射：当原选择器失败时，尝试在容器内找到合适的替代元素
    const smartSelectors = buildSmartSelectors(firstContainer, fieldsConfig);
    console.log('[ExtractData] Smart selectors built:', smartSelectors);
    
    const results = [];
    
    for (let containerIndex = 0; containerIndex < containers.length; containerIndex++) {
      const container = containers[containerIndex];
      const row = {};
      const isFirstContainer = containerIndex === 0;
      
      for (const [fieldName, config] of Object.entries(fieldsConfig)) {
        const { extractType = 'text', fieldType } = config;
        
        // 使用智能选择器（如果原选择器失败）
        const selectors = smartSelectors[fieldName] || config.selectors || [];
        
        if (isFirstContainer) {
          console.log(`[ExtractData] Field "${fieldName}": trying ${selectors?.length || 0} selectors:`, selectors);
        }
        
        if (!selectors || selectors.length === 0) {
          row[fieldName] = null;
          continue;
        }
        
        let found = false;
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
            
            // 在容器内部查找
            let element = container.querySelector(actualSelector);
            
            // 如果找不到，检查容器本身
            if (!element && container.matches && container.matches(actualSelector)) {
              element = container;
            }
            
            if (isFirstContainer && !element) {
              console.log(`[ExtractData]   Selector "${actualSelector}": not found`);
            }
            
            if (element) {
              let value;
              
              if (attrName) {
                value = element.getAttribute(attrName);
              } else if (extractType === 'attribute' || fieldType === 'link') {
                value = element.getAttribute('href') || element.getAttribute('src') || element.textContent?.trim();
              } else if (fieldType === 'media') {
                value = element.getAttribute('src') || element.getAttribute('data-src') || element.getAttribute('href');
              } else {
                value = element.textContent?.trim();
              }
              
              if (value) {
                row[fieldName] = value;
                if (isFirstContainer) {
                  console.log(`[ExtractData]   ✓ "${fieldName}" = "${value.substring(0, 50)}..." (via ${actualSelector})`);
                }
                found = true;
                break;
              }
            }
          } catch (e) {
            // 继续下一个选择器
          }
        }
        
        if (!found) {
          row[fieldName] = null;
        }
      }
      
      results.push(row);
    }
    
    // 统计
    if (results.length > 0) {
      const firstRow = results[0];
      const nonNullCount = Object.values(firstRow).filter(v => v !== null).length;
      console.log(`[ExtractData] First row: ${nonNullCount}/${Object.keys(firstRow).length} fields have values`);
    }
    
    console.log('[ExtractData] Results:', results.length, 'rows');
    return results;
  }
  
  /**
   * 智能构建选择器：当原选择器在容器内不存在时，自动检测容器内的实际元素
   */
  function buildSmartSelectors(container, fieldsConfig) {
    const smartSelectors = {};
    
    for (const [fieldName, config] of Object.entries(fieldsConfig)) {
      const { selectors, fieldType } = config;
      
      // 先检查原选择器是否有效
      let originalWorks = false;
      if (selectors && selectors.length > 0) {
        for (const sel of selectors) {
          const actualSel = sel.includes('@') ? sel.split('@')[0] : sel;
          try {
            if (container.querySelector(actualSel)) {
              originalWorks = true;
              break;
            }
          } catch (e) {}
        }
      }
      
      if (originalWorks) {
        smartSelectors[fieldName] = selectors;
        continue;
      }
      
      // 原选择器无效，根据字段类型智能检测
      console.log(`[SmartSelectors] "${fieldName}" (${fieldType}): original selectors failed, auto-detecting...`);
      
      const detected = detectFieldInContainer(container, fieldType, fieldName);
      if (detected) {
        smartSelectors[fieldName] = [detected];
        console.log(`[SmartSelectors]   ✓ Found: ${detected}`);
      } else {
        smartSelectors[fieldName] = selectors; // 保留原选择器作为后备
        console.log(`[SmartSelectors]   ✗ No suitable element found`);
      }
    }
    
    return smartSelectors;
  }
  
  /**
   * 在容器内检测特定类型的字段
   */
  function detectFieldInContainer(container, fieldType, fieldName) {
    const lowerName = (fieldName || '').toLowerCase();
    
    // 根据字段类型和名称检测
    if (fieldType === 'link' || lowerName.includes('link') || lowerName.includes('url') || lowerName.includes('链接')) {
      // 查找链接
      const link = container.querySelector('a[href]:not([href="#"]):not([href="javascript:"])');
      if (link) return 'a[href]@href';
    }
    
    if (fieldType === 'media' || lowerName.includes('image') || lowerName.includes('img') || lowerName.includes('图片') || lowerName.includes('图像')) {
      // 查找图片
      const img = container.querySelector('img[src], img[data-src]');
      if (img) {
        if (img.src) return 'img@src';
        if (img.dataset.src) return 'img@data-src';
      }
    }
    
    if (fieldType === 'number' || lowerName.includes('price') || lowerName.includes('价格') || lowerName.includes('金额')) {
      // 查找价格相关元素
      const priceSelectors = [
        '[class*="price"]',
        '[class*="cost"]',
        '[class*="amount"]',
        '[data-price]'
      ];
      for (const sel of priceSelectors) {
        const el = container.querySelector(sel);
        if (el && el.textContent?.trim()) {
          return sel;
        }
      }
    }
    
    if (lowerName.includes('title') || lowerName.includes('name') || lowerName.includes('标题') || lowerName.includes('名称')) {
      // 查找标题
      const titleSelectors = [
        'h1', 'h2', 'h3', 'h4',
        '[class*="title"]',
        '[class*="name"]:not(input)',
        '[class*="heading"]',
        'a[href] span',
        'a[href]'
      ];
      for (const sel of titleSelectors) {
        const el = container.querySelector(sel);
        if (el && el.textContent?.trim().length > 2) {
          return sel;
        }
      }
    }
    
    if (lowerName.includes('desc') || lowerName.includes('描述') || lowerName.includes('简介') || lowerName.includes('说明')) {
      // 查找描述
      const descSelectors = [
        '[class*="desc"]',
        '[class*="summary"]',
        '[class*="intro"]',
        '[class*="content"]',
        'p'
      ];
      for (const sel of descSelectors) {
        const el = container.querySelector(sel);
        if (el && el.textContent?.trim().length > 10) {
          return sel;
        }
      }
    }
    
    if (lowerName.includes('id') || lowerName.includes('编号') || lowerName.includes('标识')) {
      // 查找 ID
      const el = container.querySelector('[data-product-number], [data-id], [data-sku]');
      if (el) {
        if (el.dataset.productNumber) return '[data-product-number]@data-product-number';
        if (el.dataset.id) return '[data-id]@data-id';
        if (el.dataset.sku) return '[data-sku]@data-sku';
      }
    }
    
    return null;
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
    console.log('[AnalyzeDOMStructure] Starting DOM analysis...');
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
          // 检查这个元素是否有足够的子元素（真正的容器应该有子元素）
          const firstEl = elements[0];
          const childCount = firstEl.querySelectorAll('*').length;
          
          // 如果元素内部没有子元素或子元素太少，可能不是好的容器
          if (childCount < 2) {
            console.log(`[AnalyzeDOMStructure] Skipping ".${cls}" - too few children (${childCount})`);
            continue;
          }
          
          const sampleFields = extractSampleFields(elements[0]);
          
          console.log(`[AnalyzeDOMStructure] Found list ".${cls}": ${elements.length} items, ${sampleFields.length} fields`);
          if (sampleFields.length > 0) {
            console.log(`[AnalyzeDOMStructure]   Fields:`, sampleFields.map(f => `${f.name}(${f.selector})`).join(', '));
          }
          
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
   * 重要：确保返回的选择器能实际匹配到有内容的元素
   */
  function extractSampleFields(element) {
    if (!element) return [];
    
    console.log('[ExtractSampleFields] Analyzing element:', element.tagName, element.className);
    
    const fields = [];
    
    /**
     * 尝试多个选择器，返回第一个能匹配到有效内容的选择器
     * 关键：返回的选择器必须能在容器内通过 querySelector 找到！
     */
    function findWorkingSelector(selectors, extractAttr = null) {
      for (const selector of selectors) {
        try {
          const el = element.querySelector(selector);
          if (el) {
            let value;
            if (extractAttr) {
              value = el.getAttribute(extractAttr);
            } else {
              value = el.textContent?.trim();
            }
            
            if (value && value.length > 0) {
              // 重要：直接使用能匹配的选择器，不要再生成新的
              // 先验证这个选择器确实能在容器内找到元素
              const testEl = element.querySelector(selector);
              if (testEl) {
                console.log(`[ExtractSampleFields] ✓ Selector "${selector}" works, value: "${value.substring(0, 30)}..."`);
                return {
                  selector: selector,  // 直接使用原始选择器
                  value: value.substring(0, 100),
                  element: el
                };
              }
            }
          }
        } catch (e) {
          console.log(`[ExtractSampleFields] Selector "${selector}" failed:`, e.message);
        }
      }
      return null;
    }
    
    /**
     * 生成精确选择器（相对于容器）
     */
    function generatePreciseSelector(el, container) {
      // 优先使用唯一性高的选择器
      
      // 1. itemprop
      if (el.hasAttribute('itemprop')) {
        return `[itemprop="${el.getAttribute('itemprop')}"]`;
      }
      
      // 2. data-* 属性
      const dataAttrs = ['data-field', 'data-type', 'data-name', 'data-id'];
      for (const attr of dataAttrs) {
        if (el.hasAttribute(attr)) {
          return `[${attr}="${el.getAttribute(attr)}"]`;
        }
      }
      
      // 3. 特定 class（选择最长/最具体的）
      if (el.className && typeof el.className === 'string') {
        const classes = el.className.split(/\s+/).filter(c => c.length > 2 && !c.match(/^(active|selected|hover|focus|show|hide|visible|hidden)$/));
        if (classes.length > 0) {
          const bestClass = classes.sort((a, b) => b.length - a.length)[0];
          // 验证这个选择器在容器内是否唯一或至少能匹配
          const testSelector = `.${bestClass}`;
          if (container.querySelector(testSelector)) {
            return testSelector;
          }
        }
      }
      
      // 4. 标签 + class 组合
      const tag = el.tagName.toLowerCase();
      if (el.className && typeof el.className === 'string') {
        const firstClass = el.className.split(/\s+/)[0];
        if (firstClass) {
          return `${tag}.${firstClass}`;
        }
      }
      
      // 5. 只用标签
      return tag;
    }
    
    // === 检测各类字段 ===
    
    // 1. 标题字段
    const titleResult = findWorkingSelector([
      '[itemprop="name"]',
      '[itemprop="headline"]',
      'h1', 'h2', 'h3', 'h4',
      '[class*="title"]',
      '[class*="name"]:not(input)',
      '[class*="heading"]',
      '[class*="header"] > *:first-child'
    ]);
    if (titleResult) {
      fields.push({
        name: '标题',
        type: 'text',
        selector: titleResult.selector,
        sample: titleResult.value
      });
    }
    
    // 2. 链接字段
    const linkResult = findWorkingSelector([
      'a[href]:not([href="#"]):not([href="javascript:void(0)"])',
      '[itemprop="url"]'
    ], 'href');
    if (linkResult) {
      // 对于链接，使用特殊格式
      fields.push({
        name: '链接',
        type: 'link',
        selector: linkResult.selector + '@href',
        sample: linkResult.value
      });
    }
    
    // 3. 图片字段
    const imgResult = findWorkingSelector([
      'img[src]:not([src=""])',
      'img[data-src]',
      '[itemprop="image"]',
      '[class*="image"] img',
      '[class*="thumb"] img',
      '[class*="cover"] img'
    ], 'src') || findWorkingSelector([
      'img[data-src]'
    ], 'data-src');
    if (imgResult) {
      fields.push({
        name: '图片',
        type: 'media',
        selector: imgResult.selector + '@src',
        sample: imgResult.value
      });
    }
    
    // 4. 价格字段
    const priceResult = findWorkingSelector([
      '[itemprop="price"]',
      '[class*="price"]:not([class*="original"])',
      '[class*="cost"]',
      '[class*="amount"]',
      '[class*="money"]',
      '[data-price]'
    ]);
    if (priceResult && /[\d¥$€£]/.test(priceResult.value)) {
      fields.push({
        name: '价格',
        type: 'number',
        selector: priceResult.selector,
        sample: priceResult.value
      });
    }
    
    // 5. 时间字段
    const timeResult = findWorkingSelector([
      'time[datetime]',
      '[itemprop="datePublished"]',
      '[itemprop="dateCreated"]',
      '[class*="date"]',
      '[class*="time"]',
      '[class*="publish"]'
    ]);
    if (timeResult) {
      // 对于 time 标签优先取 datetime 属性
      let selector = timeResult.selector;
      const timeEl = timeResult.element;
      if (timeEl && timeEl.hasAttribute('datetime')) {
        selector = selector + '@datetime';
      }
      fields.push({
        name: '时间',
        type: 'time',
        selector: selector,
        sample: timeResult.value
      });
    }
    
    // 6. 描述字段
    const descResult = findWorkingSelector([
      '[itemprop="description"]',
      '[class*="desc"]',
      '[class*="summary"]',
      '[class*="intro"]',
      '[class*="abstract"]',
      '[class*="content"] > p:first-child',
      'p'
    ]);
    if (descResult && descResult.value.length > 10 && !fields.some(f => f.sample === descResult.value)) {
      fields.push({
        name: '描述',
        type: 'text',
        selector: descResult.selector,
        sample: descResult.value
      });
    }
    
    // 7. 检查 Schema.org 属性（补充其他未检测到的）
    const schemaProps = element.querySelectorAll('[itemprop]');
    schemaProps.forEach(el => {
      const propName = el.getAttribute('itemprop');
      // 跳过已经添加的常见属性
      const commonProps = ['name', 'headline', 'url', 'image', 'price', 'datePublished', 'dateCreated', 'description'];
      if (propName && !commonProps.includes(propName) && !fields.some(f => f.selector.includes(`itemprop="${propName}"`))) {
        const value = el.textContent?.trim();
        if (value && value.length > 0) {
          fields.push({
            name: propName,
            type: 'text',
            selector: `[itemprop="${propName}"]`,
            sample: value.substring(0, 50)
          });
        }
      }
    });
    
    // 8. 尝试检测其他有意义的字段（如作者、分类等）
    const authorResult = findWorkingSelector([
      '[itemprop="author"]',
      '[class*="author"]',
      '[class*="writer"]',
      '[class*="creator"]'
    ]);
    if (authorResult && !fields.some(f => f.name === '作者')) {
      fields.push({
        name: '作者',
        type: 'text',
        selector: authorResult.selector,
        sample: authorResult.value
      });
    }
    
    console.log('[ExtractSampleFields] Found fields:', fields.map(f => ({ name: f.name, selector: f.selector, sample: f.sample?.substring(0, 30) })));
    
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
  
  /**
   * 滚动页面
   */
  function scrollPage(options = {}) {
    console.log('[Scroll] Scrolling page...');
    
    if (options.scrollToBottom) {
      // 滚动到页面底部
      window.scrollTo({
        top: document.body.scrollHeight,
        behavior: 'smooth'
      });
    } else if (options.scrollBy) {
      // 滚动指定距离
      window.scrollBy({
        top: options.scrollBy,
        behavior: 'smooth'
      });
    } else {
      // 默认滚动一屏
      window.scrollBy({
        top: window.innerHeight * 0.8,
        behavior: 'smooth'
      });
    }
  }
  
  /**
   * 检测翻页元素
   */
  function detectPagination() {
    const result = {
      hasNext: false,
      nextSelector: null,
      paginationType: null
    };
    
    // 常见的下一页选择器
    const nextPageSelectors = [
      // 明确的下一页按钮
      'a[rel="next"]',
      '[aria-label*="下一页"]',
      '[aria-label*="Next"]',
      '[aria-label*="next"]',
      '[title*="下一页"]',
      '[title*="Next"]',
      
      // 文本匹配
      'a:contains("下一页")',
      'button:contains("下一页")',
      'a:contains("Next")',
      'button:contains("Next")',
      
      // 类名匹配
      '.next-page',
      '.pagination-next',
      '.page-next',
      '[class*="next-page"]',
      '[class*="pagination"] [class*="next"]',
      '[class*="pager"] [class*="next"]',
      
      // 图标按钮
      '.pagination a:last-child',
      '.pagination li:last-child a',
      '[class*="pagination"] a:last-of-type',
      
      // 箭头
      'a[href*="page="]',
      'a[href*="p="]'
    ];
    
    for (const selector of nextPageSelectors) {
      try {
        // 特殊处理 :contains 伪选择器
        if (selector.includes(':contains(')) {
          const match = selector.match(/(.*):contains\("(.+)"\)/);
          if (match) {
            const [, baseSelector, text] = match;
            const elements = document.querySelectorAll(baseSelector || '*');
            for (const el of elements) {
              if (el.textContent.includes(text) && !el.hasAttribute('disabled')) {
                result.hasNext = true;
                result.nextSelector = generateSelectorFromElement(el);
                result.paginationType = 'click';
                console.log('[Pagination] Found next button by text:', text);
                return result;
              }
            }
          }
          continue;
        }
        
        const el = document.querySelector(selector);
        if (el && !el.hasAttribute('disabled') && !el.classList.contains('disabled')) {
          result.hasNext = true;
          result.nextSelector = selector;
          result.paginationType = 'click';
          console.log('[Pagination] Found next button:', selector);
          return result;
        }
      } catch (e) {
        // 选择器无效，继续尝试
      }
    }
    
    console.log('[Pagination] No next page button found');
    return result;
  }
  
  /**
   * 前往下一页
   */
  function goToNextPage(options = {}) {
    console.log('[Pagination] Attempting to go to next page:', options);
    
    const result = { navigated: false, method: null };
    
    // 根据类型处理
    if (options.type === 'url' && options.urlPattern) {
      // URL 参数方式翻页
      result.navigated = navigateByUrl(options.urlPattern);
      result.method = 'url';
    } else if (options.type === 'click' && options.selector) {
      // 点击按钮方式翻页
      result.navigated = clickNextButton(options.selector);
      result.method = 'click';
    } else {
      // 自动检测
      const detection = detectPagination();
      if (detection.hasNext && detection.nextSelector) {
        result.navigated = clickNextButton(detection.nextSelector);
        result.method = 'auto-click';
      }
    }
    
    console.log('[Pagination] Navigation result:', result);
    return result;
  }
  
  /**
   * 点击下一页按钮
   */
  function clickNextButton(selector) {
    try {
      // 尝试多种选择器匹配
      let element = null;
      
      // 直接选择器
      element = document.querySelector(selector);
      
      // 如果没找到，尝试文本匹配
      if (!element) {
        const allLinks = document.querySelectorAll('a, button');
        for (const el of allLinks) {
          const text = el.textContent.trim().toLowerCase();
          if (text === '下一页' || text === 'next' || text === '>' || text === '»') {
            element = el;
            break;
          }
        }
      }
      
      if (element) {
        console.log('[Pagination] Clicking element:', element);
        
        // 滚动到元素可见
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        
        // 短暂延迟后点击
        setTimeout(() => {
          element.click();
        }, 300);
        
        return true;
      }
      
      console.log('[Pagination] No element found for selector:', selector);
      return false;
    } catch (error) {
      console.error('[Pagination] Click error:', error);
      return false;
    }
  }
  
  /**
   * 点击加载更多按钮
   */
  function clickLoadMore(options = {}) {
    console.log('[LoadMore] Attempting to click load more:', options);
    
    const result = { clicked: false, method: null };
    
    // 如果指定了选择器
    if (options.type === 'selector' && options.selector) {
      const element = document.querySelector(options.selector);
      if (element && isElementVisible(element)) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => element.click(), 200);
        result.clicked = true;
        result.method = 'custom-selector';
        return result;
      }
    }
    
    // 自动检测加载更多按钮
    const loadMoreSelectors = [
      // 明确的加载更多
      '[class*="load-more"]',
      '[class*="loadmore"]',
      '[class*="load_more"]',
      '[data-action*="load"]',
      '[data-action*="more"]',
      
      // 文本匹配 - 会在下面特殊处理
      'button',
      'a',
      'div[role="button"]',
      'span[role="button"]'
    ];
    
    // 先尝试 class 匹配
    for (const selector of loadMoreSelectors.slice(0, 5)) {
      try {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          if (isElementVisible(el) && !el.hasAttribute('disabled')) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => el.click(), 200);
            result.clicked = true;
            result.method = 'class-match';
            console.log('[LoadMore] Clicked element:', el);
            return result;
          }
        }
      } catch (e) {}
    }
    
    // 文本匹配
    const loadMoreTexts = ['加载更多', '查看更多', '显示更多', '更多', 'Load More', 'Show More', 'View More', 'More'];
    const clickableElements = document.querySelectorAll('button, a, [role="button"], [class*="btn"], [class*="button"]');
    
    for (const el of clickableElements) {
      const text = el.textContent?.trim().toLowerCase() || '';
      const matchesText = loadMoreTexts.some(t => text.includes(t.toLowerCase()));
      
      if (matchesText && isElementVisible(el) && !el.hasAttribute('disabled')) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => el.click(), 200);
        result.clicked = true;
        result.method = 'text-match';
        console.log('[LoadMore] Clicked element by text:', el.textContent?.trim());
        return result;
      }
    }
    
    console.log('[LoadMore] No load more button found');
    return result;
  }
  
  /**
   * 检查元素是否可见
   */
  function isElementVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return rect.width > 0 && 
           rect.height > 0 && 
           style.display !== 'none' && 
           style.visibility !== 'hidden' &&
           style.opacity !== '0';
  }
  
  /**
   * 通过 URL 参数翻页
   */
  function navigateByUrl(pattern) {
    try {
      const currentUrl = new URL(window.location.href);
      
      // 解析当前页码
      let currentPage = 1;
      const pageParams = ['page', 'p', 'pn', 'pageNum', 'pageNo'];
      
      for (const param of pageParams) {
        const value = currentUrl.searchParams.get(param);
        if (value) {
          currentPage = parseInt(value) || 1;
          break;
        }
      }
      
      // 如果有自定义模式
      if (pattern) {
        // 支持 {n} 作为页码占位符
        const nextPage = currentPage + 1;
        let newUrl = pattern.replace('{n}', String(nextPage));
        
        // 如果模式是相对路径
        if (!newUrl.startsWith('http')) {
          if (newUrl.startsWith('?')) {
            newUrl = currentUrl.origin + currentUrl.pathname + newUrl;
          } else {
            newUrl = currentUrl.origin + '/' + newUrl;
          }
        }
        
        console.log('[Pagination] Navigating to URL:', newUrl);
        window.location.href = newUrl;
        return true;
      }
      
      // 自动检测并递增页码参数
      for (const param of pageParams) {
        if (currentUrl.searchParams.has(param)) {
          currentUrl.searchParams.set(param, String(currentPage + 1));
          console.log('[Pagination] Navigating to URL:', currentUrl.toString());
          window.location.href = currentUrl.toString();
          return true;
        }
      }
      
      // 尝试添加 page 参数
      currentUrl.searchParams.set('page', '2');
      console.log('[Pagination] Adding page param, navigating to:', currentUrl.toString());
      window.location.href = currentUrl.toString();
      return true;
      
    } catch (error) {
      console.error('[Pagination] URL navigation error:', error);
      return false;
    }
  }

  // 启动
  init();

})();
