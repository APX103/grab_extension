// background/background.js
import { SelectorService } from '../shared/selector-service.js';

/**
 * 后台服务
 * 协调各组件间的通信和状态管理
 */

// 状态
let currentState = 'IDLE';
let selectorService = null;
let sessionData = {};
let apiSettings = {};

// 初始化
chrome.runtime.onInstalled.addListener(() => {
  console.log('智能网页爬取助手已安装');
});

// 消息处理
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender, sendResponse);
  return true; // 保持消息通道开放（异步响应）
});

/**
 * 处理消息
 */
async function handleMessage(message, sender, sendResponse) {
  const { action, data } = message;
  
  try {
    switch (action) {
      case 'INIT_SELECTOR_SERVICE':
        await initSelectorService(data.apiKey);
        sendResponse({ success: true });
        break;
        
      case 'GET_SELECTORS':
        const selectors = await getSelectors(data.fields, data.pageContext);
        sendResponse({ success: true, data: selectors });
        break;
        
      case 'UPDATE_SELECTORS':
        updateSelectors(data.fieldName, data.selectors);
        sendResponse({ success: true });
        break;
        
      case 'EXTRACT_DATA':
        const result = extractData(data.container, data.fieldsConfig);
        sendResponse({ success: true, data: result });
        break;
        
      case 'GET_EXTRACTION_REPORT':
        const report = getExtractionReport();
        sendResponse({ success: true, data: report });
        break;
        
      case 'SETTINGS_UPDATED':
        apiSettings = data;
        console.log('API 设置已更新:', apiSettings);
        sendResponse({ success: true });
        break;
        
      case 'GET_API_SETTINGS':
        sendResponse({ success: true, data: apiSettings });
        break;
        
      case 'AI_ANALYZE':
        const aiResult = await callAIAPI(data.prompt);
        sendResponse({ success: true, data: aiResult });
        break;
        
      default:
        sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('Message handler error:', error);
    sendResponse({ success: false, error: error.message });
  }
}

/**
 * 初始化选择器服务
 */
async function initSelectorService(apiKey) {
  // 这里需要实际的 AI 客户端实现
  // 暂时使用 null，表示只使用本地生成
  selectorService = new SelectorService(null);
}

/**
 * 获取选择器
 */
async function getSelectors(fields, pageContext) {
  if (!selectorService) {
    selectorService = new SelectorService(null);
  }
  
  return await selectorService.getSelectorsForFields(fields, pageContext);
}

/**
 * 更新选择器
 */
function updateSelectors(fieldName, selectors) {
  if (selectorService) {
    selectorService.updateFieldSelectors(fieldName, selectors);
  }
}

/**
 * 提取数据
 */
function extractData(container, fieldsConfig) {
  if (!selectorService) {
    selectorService = new SelectorService(null);
  }
  
  return selectorService.extractData(container, fieldsConfig);
}

/**
 * 获取提取报告
 */
function getExtractionReport() {
  if (!selectorService) {
    return [];
  }
  
  return selectorService.getExtractionReport();
}

/**
 * 调用 AI API
 */
async function callAIAPI(prompt) {
  // 从存储加载设置
  const settings = await chrome.storage.local.get(['apiEndpoint', 'apiKey', 'apiModel']);
  
  if (!settings.apiKey) {
    throw new Error('请先在设置中配置 API Key');
  }
  
  const response = await fetch(settings.apiEndpoint || 'https://open.bigmodel.cn/api/paas/v4/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${settings.apiKey}`
    },
    body: JSON.stringify({
      model: settings.apiModel || 'glm-4-flash',
      messages: [
        { role: 'user', content: prompt }
      ]
    })
  });
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || 'API 调用失败');
  }
  
  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

// 启动时加载设置
chrome.storage.local.get(['apiEndpoint', 'apiKey', 'apiModel']).then(settings => {
  apiSettings = settings;
  console.log('已加载 API 设置');
});
