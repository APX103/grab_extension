// content/content.js
// Content Script - 注入到网页中运行

import { ElementPicker, generateSelectorFromElement, ElementHighlighter } from './element-picker.js';

/**
 * Content Script 主入口
 * 负责与页面 DOM 交互，响应来自 sidebar/background 的消息
 */

// 元素选择器实例
let elementPicker = null;
let highlighter = null;

// 初始化
function init() {
  highlighter = new ElementHighlighter();
  
  // 监听来自扩展的消息
  chrome.runtime.onMessage.addListener(handleMessage);
  
  console.log('智能网页爬取助手 - Content Script 已加载');
}

/**
 * 处理消息
 */
function handleMessage(message, sender, sendResponse) {
  const { action, data } = message;
  
  try {
    switch (action) {
      case 'START_ELEMENT_PICKER':
        startElementPicker(data, sendResponse);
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
        
      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('Content script error:', error);
    sendResponse({ success: false, error: error.message });
  }
  
  return false;
}

/**
 * 启动元素选择器
 */
function startElementPicker(options, sendResponse) {
  if (elementPicker) {
    elementPicker.stop();
  }
  
  elementPicker = new ElementPicker({
    onSelect: (result) => {
      sendResponse({ success: true, data: result });
    },
    onHover: (element) => {
      // 可选：发送悬停信息
    }
  });
  
  elementPicker.start();
}

/**
 * 停止元素选择器
 */
function stopElementPicker() {
  if (elementPicker) {
    elementPicker.stop();
    elementPicker = null;
  }
}

/**
 * 高亮元素
 */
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

/**
 * 清除高亮
 */
function clearHighlight() {
  highlighter.unhighlight();
}

/**
 * 测试选择器
 */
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

/**
 * 提取数据
 */
function extractData(containerSelector, fieldsConfig) {
  const containers = containerSelector 
    ? document.querySelectorAll(containerSelector)
    : [document.body];
  
  console.log('[ExtractData] containerSelector:', containerSelector, 'found:', containers.length);
  console.log('[ExtractData] fieldsConfig:', fieldsConfig);
  
  const results = [];
  
  for (const container of containers) {
    const row = {};
    
    for (const [fieldName, config] of Object.entries(fieldsConfig)) {
      const { selectors, extractType = 'text', fieldType } = config;
      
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
            
            // 如果选择器明确指定了属性
            if (attrName) {
              value = element.getAttribute(attrName);
            }
            // 根据 extractType 或 fieldType 决定提取方式
            else if (extractType === 'attribute' || fieldType === 'link') {
              // 链接类型优先获取 href
              value = element.getAttribute('href') || element.getAttribute('src') || element.textContent?.trim();
            }
            else if (fieldType === 'media') {
              // 媒体类型优先获取 src
              value = element.getAttribute('src') || element.getAttribute('data-src') || element.getAttribute('href');
            }
            else {
              // 默认提取文本
              value = element.textContent?.trim();
            }
            
            if (value) {
              row[fieldName] = value;
              console.log(`[ExtractData] ${fieldName}: found value with selector "${actualSelector}":`, value.substring(0, 50));
              break;
            }
          }
        } catch (e) {
          console.warn(`[ExtractData] Error with selector "${selector}":`, e.message);
          // 继续尝试下一个选择器
        }
      }
      
      if (!row[fieldName]) {
        row[fieldName] = null;
        console.log(`[ExtractData] ${fieldName}: no value found`);
      }
    }
    
    results.push(row);
  }
  
  console.log('[ExtractData] Results:', results.length, 'rows');
  return results;
}

/**
 * 获取页面信息
 */
function getPageInfo() {
  return {
    url: window.location.href,
    title: document.title,
    domain: window.location.hostname
  };
}

/**
 * 获取元素上下文（用于 AI 分析）
 */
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

// 启动
init();
