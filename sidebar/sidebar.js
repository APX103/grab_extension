// sidebar/sidebar.js
import { SelectorEditor } from './components/selector-editor.js';

/**
 * Sidebar 主控制器
 */
class SidebarController {
  constructor() {
    this.currentStep = 1;
    this.fields = [];
    this.containerSelector = null;
    this.extractedData = [];
    this.selectorEditor = null;
    this.isAnalyzing = false;
    this.isScraping = false;
    
    this.init();
  }
  
  init() {
    this.bindEvents();
    this.initSelectorEditor();
  }
  
  /**
   * 绑定事件
   */
  bindEvents() {
    // AI 分析
    document.getElementById('btn-analyze').addEventListener('click', () => {
      this.startAIAnalysis();
    });
    
    // 重新分析
    document.getElementById('btn-reanalyze')?.addEventListener('click', () => {
      this.resetAnalysis();
    });
    
    // 添加字段
    document.getElementById('btn-add-field')?.addEventListener('click', () => {
      this.addField();
    });
    
    // AI 对话
    document.getElementById('btn-ai-chat')?.addEventListener('click', () => {
      this.sendAIChat();
    });
    
    // AI 对话回车发送
    document.getElementById('ai-chat-input')?.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.sendAIChat();
    });
    
    // 抓取选项切换
    document.getElementById('opt-scroll-load')?.addEventListener('change', (e) => {
      document.getElementById('scroll-options').style.display = e.target.checked ? 'block' : 'none';
    });
    
    document.getElementById('opt-load-more')?.addEventListener('change', (e) => {
      document.getElementById('load-more-options').style.display = e.target.checked ? 'block' : 'none';
    });
    
    document.getElementById('load-more-type')?.addEventListener('change', (e) => {
      document.getElementById('load-more-selector-group').style.display = e.target.value === 'selector' ? 'flex' : 'none';
    });
    
    document.getElementById('opt-pagination')?.addEventListener('change', (e) => {
      document.getElementById('pagination-options').style.display = e.target.checked ? 'block' : 'none';
    });
    
    document.getElementById('pagination-type')?.addEventListener('change', (e) => {
      const type = e.target.value;
      document.getElementById('pagination-selector-group').style.display = type === 'click' ? 'flex' : 'none';
      document.getElementById('pagination-url-group').style.display = type === 'url' ? 'flex' : 'none';
    });
    
    // 步骤导航
    document.getElementById('btn-next-1')?.addEventListener('click', () => this.startScraping());
    document.getElementById('btn-back-1')?.addEventListener('click', () => this.goToStep(1));
    document.getElementById('btn-next-2')?.addEventListener('click', () => this.goToStep(3));
    document.getElementById('btn-back-2')?.addEventListener('click', () => this.goToStep(2));
    
    // 导出
    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      this.exportAsJSON();
    });
    
    document.getElementById('btn-export-csv')?.addEventListener('click', () => {
      this.exportAsCSV();
    });
    
    // 新建任务
    document.getElementById('btn-new-task')?.addEventListener('click', () => {
      this.resetTask();
    });
  }
  
  /**
   * 获取抓取选项
   */
  getScrapeOptions() {
    return {
      scrollLoad: {
        enabled: document.getElementById('opt-scroll-load')?.checked || false,
        times: parseInt(document.getElementById('scroll-times')?.value) || 3,
        interval: parseFloat(document.getElementById('scroll-interval')?.value) || 1
      },
      loadMore: {
        enabled: document.getElementById('opt-load-more')?.checked || false,
        type: document.getElementById('load-more-type')?.value || 'auto',
        selector: document.getElementById('load-more-selector')?.value || '',
        maxTimes: parseInt(document.getElementById('load-more-times')?.value) || 5,
        interval: parseFloat(document.getElementById('load-more-interval')?.value) || 1.5
      },
      pagination: {
        enabled: document.getElementById('opt-pagination')?.checked || false,
        type: document.getElementById('pagination-type')?.value || 'auto',
        selector: document.getElementById('pagination-selector')?.value || '',
        urlPattern: document.getElementById('pagination-url-pattern')?.value || '',
        maxPages: parseInt(document.getElementById('max-pages')?.value) || 5
      }
    };
  }
  
  /**
   * 开始抓取
   */
  async startScraping() {
    const options = this.getScrapeOptions();
    console.log('[Sidebar] Starting scrape with options:', options);
    
    // 切换到预览步骤
    this.goToStep(2);
    
    // 显示进度
    const reportDiv = document.getElementById('extraction-report');
    const thead = document.querySelector('#preview-table thead');
    const tbody = document.querySelector('#preview-table tbody');
    
    const fieldNames = this.fields.map(f => f.name).filter(n => n);
    thead.innerHTML = `<tr>${fieldNames.map(n => `<th>${n}</th>`).join('')}</tr>`;
    
    // 显示抓取进度
    reportDiv.innerHTML = `
      <div class="scrape-progress">
        <div class="progress-header">
          <span class="progress-title">
            <span class="loading-spinner"></span>
            正在抓取数据...
          </span>
          <button class="btn-cancel-scrape" id="btn-cancel-scrape">取消</button>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" id="progress-fill" style="width: 0%"></div>
        </div>
        <div class="progress-stats" id="progress-stats">准备中...</div>
        <div class="progress-log" id="progress-log"></div>
      </div>
    `;
    
    this.isScraping = true;
    document.getElementById('btn-cancel-scrape')?.addEventListener('click', () => {
      this.isScraping = false;
      this.addProgressLog('用户取消抓取');
    });
    
    tbody.innerHTML = '<tr><td colspan="' + fieldNames.length + '">正在抓取数据...</td></tr>';
    
    try {
      await this.executeScraping(options, fieldNames);
    } catch (error) {
      console.error('Scraping failed:', error);
      this.addProgressLog(`❌ 抓取出错: ${error.message}`);
    }
    
    this.isScraping = false;
    this.showScrapingComplete();
  }
  
  /**
   * 执行抓取
   */
  async executeScraping(options, fieldNames) {
    const fieldsConfig = this.buildFieldsConfig();
    this.extractedData = [];
    let currentPage = 1;
    let totalMaxOperations = options.pagination.enabled ? options.pagination.maxPages : 1;
    
    // 用于去重
    const seenDataKeys = new Set();
    
    do {
      if (!this.isScraping) break;
      
      let loadMoreCount = 0;
      
      // 1. 滚动加载（如果启用）
      if (options.scrollLoad.enabled) {
        this.updateProgressStats(`第 ${currentPage} 页: 滚动加载中...`);
        try {
          await this.executeScrollLoad(options.scrollLoad);
          this.addProgressLog(`📜 滚动加载完成`);
        } catch (e) {
          this.addProgressLog(`⚠️ 滚动加载出错，继续采集: ${e.message}`);
        }
      }
      
      // 2. 点击加载更多（如果启用）
      if (options.loadMore.enabled) {
        this.updateProgressStats(`第 ${currentPage} 页: 点击加载更多...`);
        try {
          loadMoreCount = await this.executeLoadMore(options.loadMore);
          if (loadMoreCount > 0) {
            this.addProgressLog(`➕ 成功点击加载更多 ${loadMoreCount} 次`);
          } else {
            this.addProgressLog(`⚠️ 未找到加载更多按钮，继续采集`);
          }
        } catch (e) {
          this.addProgressLog(`⚠️ 加载更多出错，继续采集: ${e.message}`);
        }
      }
      
      // 3. 提取当前页数据
      this.updateProgressStats(`第 ${currentPage} 页: 提取数据中...`);
      this.addProgressLog(`📄 正在提取第 ${currentPage} 页数据...`);
      
      try {
        const pageData = await this.extractCurrentPage(fieldsConfig);
        
        if (pageData && pageData.length > 0) {
          // 去重：基于数据内容生成 key
          let newCount = 0;
          for (const row of pageData) {
            const key = JSON.stringify(row);
            if (!seenDataKeys.has(key)) {
              seenDataKeys.add(key);
              this.extractedData.push(row);
              newCount++;
            }
          }
          
          this.addProgressLog(`✅ 第 ${currentPage} 页提取了 ${pageData.length} 条数据（${newCount} 条新数据）`);
          this.updatePreviewTable(fieldNames);
        } else {
          this.addProgressLog(`⚠️ 第 ${currentPage} 页未提取到数据，继续尝试`);
        }
      } catch (e) {
        this.addProgressLog(`⚠️ 提取出错: ${e.message}，继续尝试`);
      }
      
      // 更新进度
      const progress = (currentPage / totalMaxOperations) * 100;
      document.getElementById('progress-fill').style.width = `${Math.min(progress, 100)}%`;
      
      // 4. 翻页（如果启用）
      if (!this.isScraping) break;
      if (!options.pagination.enabled) break;
      if (currentPage >= options.pagination.maxPages) {
        this.addProgressLog(`📊 已达到最大页数 ${options.pagination.maxPages}`);
        break;
      }
      
      // 尝试翻页
      let hasNextPage = false;
      try {
        hasNextPage = await this.goToNextPage(options.pagination);
      } catch (e) {
        this.addProgressLog(`⚠️ 翻页出错: ${e.message}`);
      }
      
      if (!hasNextPage) {
        this.addProgressLog('📊 没有更多页面或翻页失败');
        break;
      }
      
      currentPage++;
      this.addProgressLog(`➡️ 正在前往第 ${currentPage} 页...`);
      
      // 等待页面加载
      await this.sleep(1500);
      
    } while (this.isScraping);
    
    // 确保至少提取了当前可见的数据
    if (this.extractedData.length === 0) {
      this.addProgressLog('⚠️ 未通过配置选项获取到数据，尝试直接采集当前页...');
      try {
        const fallbackData = await this.extractCurrentPage(fieldsConfig);
        if (fallbackData && fallbackData.length > 0) {
          this.extractedData = fallbackData;
          this.addProgressLog(`✅ 直接采集获取了 ${fallbackData.length} 条数据`);
          this.updatePreviewTable(fieldNames);
        }
      } catch (e) {
        this.addProgressLog(`❌ 直接采集也失败: ${e.message}`);
      }
    }
  }
  
  /**
   * 执行加载更多
   */
  async executeLoadMore(loadMoreOptions) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let successCount = 0;
    
    for (let i = 0; i < loadMoreOptions.maxTimes; i++) {
      if (!this.isScraping) break;
      
      this.addProgressLog(`➕ 尝试加载更多 ${i + 1}/${loadMoreOptions.maxTimes}`);
      
      try {
        const response = await chrome.tabs.sendMessage(tab.id, {
          action: 'CLICK_LOAD_MORE',
          data: {
            type: loadMoreOptions.type,
            selector: loadMoreOptions.selector
          }
        });
        
        if (response.success && response.data?.clicked) {
          successCount++;
          await this.sleep(loadMoreOptions.interval * 1000);
        } else {
          this.addProgressLog(`⚠️ 未找到加载更多按钮`);
          break;
        }
      } catch (e) {
        this.addProgressLog(`⚠️ 加载更多失败: ${e.message}`);
        break;
      }
    }
    
    return successCount;
  }
  
  /**
   * 执行滚动加载
   */
  async executeScrollLoad(scrollOptions) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    for (let i = 0; i < scrollOptions.times; i++) {
      if (!this.isScraping) break;
      
      this.addProgressLog(`📜 滚动加载 ${i + 1}/${scrollOptions.times}`);
      
      await chrome.tabs.sendMessage(tab.id, {
        action: 'SCROLL_PAGE',
        data: { scrollToBottom: true }
      });
      
      await this.sleep(scrollOptions.interval * 1000);
    }
  }
  
  /**
   * 提取当前页数据
   */
  async extractCurrentPage(fieldsConfig) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    console.log('[Sidebar] extractCurrentPage called');
    console.log('[Sidebar] containerSelector:', this.containerSelector);
    console.log('[Sidebar] fieldsConfig:', JSON.stringify(fieldsConfig, null, 2));
    console.log('[Sidebar] this.fields:', JSON.stringify(this.fields, null, 2));
    
    try {
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'EXTRACT_DATA',
        data: {
          containerSelector: this.containerSelector,
          fieldsConfig
        }
      });
      
      console.log('[Sidebar] EXTRACT_DATA response:', response);
      
      if (response.success) {
        // 检查数据质量
        const data = response.data || [];
        if (data.length > 0) {
          const firstRow = data[0];
          const nonNullFields = Object.entries(firstRow).filter(([k, v]) => v !== null);
          console.log('[Sidebar] First row non-null fields:', nonNullFields);
          
          if (nonNullFields.length === 0) {
            console.warn('[Sidebar] WARNING: All fields are null in first row!');
            console.log('[Sidebar] First row:', firstRow);
          }
        }
        return data;
      }
    } catch (error) {
      console.error('Extract failed:', error);
    }
    
    return [];
  }
  
  /**
   * 前往下一页
   */
  async goToNextPage(paginationOptions) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    try {
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'GO_TO_NEXT_PAGE',
        data: paginationOptions
      });
      
      return response.success && response.data?.navigated;
    } catch (error) {
      console.error('Pagination failed:', error);
      return false;
    }
  }
  
  /**
   * 构建字段配置
   */
  buildFieldsConfig() {
    const fieldsConfig = {};
    this.fields.forEach(f => {
      if (f.name) {
        // 根据字段类型生成带属性提取标记的默认选择器
        let defaultSelectors = [];
        if (f.type === 'link') {
          // 链接类型：优先提取 href 属性
          defaultSelectors = ['a[href]@href', 'a@href', '[href]@href', `[class*="link"] a@href`, `[class*="url"]@href`];
        } else if (f.type === 'media') {
          // 媒体类型：优先提取 src 属性
          defaultSelectors = ['img@src', 'img@data-src', 'video@src', '[class*="image"] img@src', '[class*="img"] img@src', '[class*="thumb"] img@src'];
        } else if (f.type === 'time') {
          // 时间类型：优先提取 datetime 属性或文本
          defaultSelectors = ['time@datetime', 'time', '[datetime]@datetime', '[class*="date"]', '[class*="time"]'];
        } else if (f.type === 'number') {
          defaultSelectors = [`[class*="price"]`, `[class*="amount"]`, `[class*="num"]`, `[class*="count"]`, `[class*="money"]`];
        } else {
          // 文本类型
          defaultSelectors = [
            'h1', 'h2', 'h3', 'h4',
            `[class*="title"]`, `[class*="name"]`, 
            `[class*="text"]`, `[class*="content"]`,
            'p', 'span'
          ];
        }
        
        // 使用字段自带的选择器，如果没有则使用默认选择器
        const selectors = f.selectors && f.selectors.length > 0 ? f.selectors : defaultSelectors;
        
        console.log(`[buildFieldsConfig] Field "${f.name}": type=${f.type}, using selectors:`, selectors);
        
        fieldsConfig[f.name] = {
          selectors: selectors,
          extractType: f.type === 'link' || f.type === 'media' ? 'attribute' : 'text',
          fieldType: f.type
        };
      }
    });
    return fieldsConfig;
  }
  
  /**
   * 更新进度统计
   */
  updateProgressStats(text) {
    const stats = document.getElementById('progress-stats');
    if (stats) stats.textContent = text;
  }
  
  /**
   * 添加进度日志
   */
  addProgressLog(message) {
    const log = document.getElementById('progress-log');
    if (log) {
      const item = document.createElement('div');
      item.className = 'log-item';
      item.textContent = `${new Date().toLocaleTimeString()} - ${message}`;
      log.appendChild(item);
      log.scrollTop = log.scrollHeight;
    }
  }
  
  /**
   * 更新预览表格
   */
  updatePreviewTable(fieldNames) {
    const tbody = document.querySelector('#preview-table tbody');
    if (!tbody) return;
    
    tbody.innerHTML = this.extractedData.slice(0, 20).map(row => 
      `<tr>${fieldNames.map(name => 
        `<td>${this.escapeHtml(this.truncate(row[name] || '', 30))}</td>`
      ).join('')}</tr>`
    ).join('');
    
    if (this.extractedData.length > 20) {
      tbody.innerHTML += `<tr><td colspan="${fieldNames.length}" style="text-align:center;color:#666;">... 共 ${this.extractedData.length} 条数据</td></tr>`;
    }
  }
  
  /**
   * 显示抓取完成
   */
  showScrapingComplete() {
    const reportDiv = document.getElementById('extraction-report');
    const fieldNames = this.fields.map(f => f.name).filter(n => n);
    
    const successCount = fieldNames.filter(name => 
      this.extractedData.some(row => row[name])
    ).length;
    
    reportDiv.innerHTML = `
      <div class="report-summary">
        <span class="stat-item stat-success">✅ ${successCount} 个字段提取成功</span>
        <span class="stat-item">${this.extractedData.length} 条数据</span>
      </div>
    `;
    
    this.updatePreviewTable(fieldNames);
  }
  
  /**
   * 睡眠函数
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  /**
   * 初始化选择器编辑器
   */
  initSelectorEditor() {
    const container = document.getElementById('selector-editor-container');
    this.selectorEditor = new SelectorEditor(container, {
      onSave: (fieldName, selectors) => {
        this.updateFieldSelectors(fieldName, selectors);
      },
      onTest: (selector) => {
        this.testSelector(selector);
      },
      onManualSelect: (fieldName) => {
        this.startFieldSelection(fieldName);
      }
    });
  }
  
  /**
   * 开始 AI 分析
   */
  async startAIAnalysis() {
    if (this.isAnalyzing) return;
    this.isAnalyzing = true;
    
    const userIntent = document.getElementById('user-intent').value.trim();
    
    // 显示分析状态
    document.getElementById('analysis-status').style.display = 'flex';
    document.getElementById('btn-analyze').disabled = true;
    
    try {
      // 0. 先检查页面是否可访问
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (this.isRestrictedPage(tab?.url)) {
        throw new Error('RESTRICTED_PAGE');
      }
      
      // 1. 获取页面信息
      this.updateAnalysisStatus('正在连接页面...');
      let pageInfo;
      try {
        pageInfo = await this.getPageInfo();
      } catch (e) {
        // 如果获取页面信息失败，尝试注入 content script
        console.log('[Sidebar] getPageInfo failed, trying to inject content script');
        await this.ensureContentScriptInjected(tab.id);
        pageInfo = await this.getPageInfo();
      }
      
      // 2. 分析页面 DOM
      this.updateAnalysisStatus('正在分析页面 DOM...');
      const domAnalysis = await this.analyzeDOMStructure();
      
      // 3. 调用 AI 分析
      this.updateAnalysisStatus('AI 正在分析数据结构...');
      const aiResult = await this.callAIForAnalysis(pageInfo, domAnalysis, userIntent);
      
      // 4. 显示结果
      this.showAnalysisResult(aiResult);
      
    } catch (error) {
      console.error('AI 分析失败:', error);
      this.showAnalysisError(error.message);
    } finally {
      this.isAnalyzing = false;
      document.getElementById('analysis-status').style.display = 'none';
      document.getElementById('btn-analyze').disabled = false;
    }
  }
  
  /**
   * 更新分析状态文字
   */
  updateAnalysisStatus(text) {
    document.getElementById('analysis-status-text').textContent = text;
  }
  
  /**
   * 获取页面信息
   */
  async getPageInfo() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tab.id, {
      action: 'GET_PAGE_INFO'
    });
    return response.data;
  }
  
  /**
   * 分析 DOM 结构
   */
  async analyzeDOMStructure() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      console.log('[Sidebar] Analyzing DOM for tab:', tab.id, tab.url);
      
      // 检查是否是特殊页面
      if (this.isRestrictedPage(tab.url)) {
        throw new Error('RESTRICTED_PAGE');
      }
      
      // 尝试注入 content script（如果尚未注入）
      await this.ensureContentScriptInjected(tab.id);
      
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'ANALYZE_DOM_STRUCTURE'
      });
      
      console.log('[Sidebar] DOM analysis response:', response);
      
      if (!response || !response.success) {
        console.warn('[Sidebar] DOM analysis failed, using fallback');
        return { lists: [], pageInfo: {} };
      }
      
      return response.data || { lists: [], pageInfo: {} };
    } catch (error) {
      console.error('[Sidebar] Error analyzing DOM:', error);
      
      // 特殊处理连接错误
      if (error.message?.includes('Could not establish connection') || 
          error.message?.includes('Receiving end does not exist')) {
        throw new Error('CONTENT_SCRIPT_NOT_LOADED');
      }
      
      if (error.message === 'RESTRICTED_PAGE') {
        throw error;
      }
      
      // 返回空结构，让 localAnalysis 使用默认值
      return { lists: [], pageInfo: {} };
    }
  }
  
  /**
   * 检查是否是受限页面
   */
  isRestrictedPage(url) {
    if (!url) return true;
    const restrictedPrefixes = [
      'chrome://',
      'chrome-extension://',
      'edge://',
      'about:',
      'file://',
      'view-source:',
      'devtools://'
    ];
    return restrictedPrefixes.some(prefix => url.startsWith(prefix));
  }
  
  /**
   * 确保 content script 已注入
   */
  async ensureContentScriptInjected(tabId) {
    try {
      // 尝试发送一个简单的 ping 消息
      await chrome.tabs.sendMessage(tabId, { action: 'PING' });
    } catch (error) {
      // 如果失败，尝试手动注入
      console.log('[Sidebar] Attempting to inject content script...');
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tabId },
          files: ['content/content-bundle.js']
        });
        // 等待脚本初始化
        await this.sleep(500);
        console.log('[Sidebar] Content script injected successfully');
      } catch (injectError) {
        console.error('[Sidebar] Failed to inject content script:', injectError);
        throw new Error('CONTENT_SCRIPT_NOT_LOADED');
      }
    }
  }
  
  /**
   * 调用 AI 分析
   */
  async callAIForAnalysis(pageInfo, domAnalysis, userIntent) {
    // 检查是否配置了 API
    const settings = await chrome.storage.local.get(['apiKey']);
    
    if (!settings.apiKey) {
      // 没有 API Key，使用本地分析
      return this.localAnalysis(domAnalysis, userIntent);
    }
    
    // 构建 prompt
    const prompt = this.buildAnalysisPrompt(pageInfo, domAnalysis, userIntent);
    
    // 调用 AI
    const response = await chrome.runtime.sendMessage({
      action: 'AI_ANALYZE',
      data: { prompt }
    });
    
    if (!response.success) {
      throw new Error(response.error || 'AI 分析失败');
    }
    
    // 解析 AI 返回
    return this.parseAIAnalysisResult(response.data, domAnalysis);
  }
  
  /**
   * 本地分析（无 AI 时使用）
   */
  localAnalysis(domAnalysis, userIntent) {
    console.log('[Sidebar] localAnalysis input:', domAnalysis);
    
    // 详细显示检测到的列表
    if (domAnalysis?.lists?.length > 0) {
      console.log('[Sidebar] Detected lists:');
      domAnalysis.lists.forEach((list, i) => {
        console.log(`  ${i + 1}. selector="${list.selector}", count=${list.count}, fields=${list.sampleFields?.length || 0}`);
        if (list.sampleFields) {
          list.sampleFields.forEach(f => {
            console.log(`      - ${f.name}: selector="${f.selector}", sample="${f.sample?.substring(0, 30)}..."`);
          });
        }
      });
    }
    
    // 选择最可能的列表
    const bestList = domAnalysis?.lists?.[0] || {
      selector: 'body',
      count: 1,
      sampleFields: []
    };
    
    // 默认字段配置 - 使用 @attr 格式明确指定属性提取
    const defaultFields = [
      { name: '标题', type: 'text', selector: 'h1, h2, h3, h4, [class*="title"], [class*="name"]' },
      { name: '链接', type: 'link', selector: 'a[href]@href' },
      { name: '图片', type: 'media', selector: 'img@src' },
      { name: '描述', type: 'text', selector: 'p, [class*="desc"], [class*="content"], [class*="summary"]' }
    ];
    
    // 推断字段 - 确保有有效的字段
    let fields = [];
    if (bestList.sampleFields && bestList.sampleFields.length > 0) {
      fields = bestList.sampleFields.slice(0, 6);
    } else {
      fields = defaultFields;
    }
    
    console.log('[Sidebar] localAnalysis result:', {
      containerSelector: bestList.selector,
      containerCount: bestList.count,
      fields: fields
    });
    
    return {
      containerSelector: bestList.selector,
      containerCount: bestList.count,
      fields: fields
    };
  }
  
  /**
   * 构建分析 Prompt
   */
  buildAnalysisPrompt(pageInfo, domAnalysis, userIntent) {
    const listsInfo = (domAnalysis.lists || []).slice(0, 5).map((list, i) => 
      `${i + 1}. 选择器: ${list.selector}, 数量: ${list.count} 个, 示例字段: ${list.sampleFields?.map(f => f.name).join(', ') || '无'}`
    ).join('\n');
    
    return `分析以下网页，找出最可能的数据列表并推荐要提取的字段。

页面信息：
- URL: ${pageInfo.url}
- 标题: ${pageInfo.title}

${userIntent ? `用户需求: ${userIntent}` : ''}

检测到的可能列表：
${listsInfo || '未检测到明显列表'}

请返回 JSON 格式（不要 markdown 代码块）：
{
  "containerSelector": "最佳列表的CSS选择器",
  "containerCount": 数量,
  "fields": [
    {"name": "字段名", "type": "text|number|link|media|time|identifier", "selector": "推荐的CSS选择器"}
  ],
  "explanation": "简短说明为什么选择这个列表"
}

注意：
- fields 应该包含 3-8 个最相关的字段
- type 必须是: text, number, link, media, time, identifier 之一
- selector 应该是相对于列表项的选择器`;
  }
  
  /**
   * 解析 AI 分析结果
   */
  parseAIAnalysisResult(aiResponse, domAnalysis) {
    try {
      // 尝试提取 JSON
      let jsonStr = aiResponse;
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonStr = jsonMatch[0];
      }
      
      const result = JSON.parse(jsonStr);
      return {
        containerSelector: result.containerSelector || domAnalysis.lists?.[0]?.selector || 'body',
        containerCount: result.containerCount || 1,
        fields: result.fields || [],
        explanation: result.explanation || ''
      };
    } catch (error) {
      console.warn('解析 AI 结果失败，使用本地分析:', error);
      return this.localAnalysis(domAnalysis, '');
    }
  }
  
  /**
   * 显示分析结果
   */
  showAnalysisResult(result) {
    console.log('[Sidebar] showAnalysisResult called with:', result);
    
    // 保存容器选择器
    this.containerSelector = result.containerSelector;
    
    // 显示检测到的列表
    document.getElementById('detected-selector').textContent = result.containerSelector;
    document.getElementById('detected-count').textContent = `找到 ${result.containerCount} 个数据项`;
    
    // 设置字段 - 确保选择器被正确保存
    this.fields = result.fields.map((f, i) => {
      // 处理选择器：可能是 selector (单数) 或 selectors (数组)
      let fieldSelectors = [];
      if (f.selectors && Array.isArray(f.selectors)) {
        fieldSelectors = f.selectors;
      } else if (f.selector) {
        fieldSelectors = [f.selector];
      }
      
      console.log(`[Sidebar] Field "${f.name}": type=${f.type}, selectors=`, fieldSelectors, 'sample=', f.sample);
      
      return {
        id: `field-${Date.now()}-${i}`,
        name: f.name,
        type: f.type || 'text',
        selectors: fieldSelectors
      };
    });
    
    console.log('[Sidebar] Final this.fields:', this.fields);
    
    this.renderFields();
    
    // 切换显示
    document.getElementById('before-analysis').style.display = 'none';
    document.getElementById('after-analysis').style.display = 'block';
    
    // 如果有解释，显示在对话区
    if (result.explanation) {
      const chatResponse = document.getElementById('ai-chat-response');
      chatResponse.textContent = `💡 ${result.explanation}`;
      chatResponse.className = 'chat-response';
      chatResponse.style.display = 'block';
    }
  }
  
  /**
   * 显示分析错误
   */
  showAnalysisError(message) {
    let errorMsg = '';
    let solution = '';
    
    if (message === 'CONTENT_SCRIPT_NOT_LOADED' || message.includes('Could not establish connection')) {
      errorMsg = '无法连接到页面';
      solution = '请刷新当前网页后重试。\n\n如果问题持续，请尝试：\n1. 关闭并重新打开该网页\n2. 在 chrome://extensions 中重新加载扩展';
    } else if (message === 'RESTRICTED_PAGE') {
      errorMsg = '无法在此页面使用';
      solution = '此扩展无法在 Chrome 内部页面（如 chrome://、扩展页面等）上运行。\n\n请打开一个普通网页后再使用。';
    } else {
      errorMsg = message;
      solution = '请确保：\n1. 已在设置中配置 API Key（可选）\n2. 网络连接正常\n3. 页面已完全加载';
    }
    
    alert(`❌ ${errorMsg}\n\n${solution}`);
  }
  
  /**
   * 重置分析
   */
  resetAnalysis() {
    document.getElementById('before-analysis').style.display = 'block';
    document.getElementById('after-analysis').style.display = 'none';
    document.getElementById('ai-chat-response').style.display = 'none';
    this.fields = [];
    this.containerSelector = null;
  }
  
  /**
   * 发送 AI 对话
   */
  async sendAIChat() {
    const input = document.getElementById('ai-chat-input');
    const message = input.value.trim();
    
    if (!message) return;
    
    const chatResponse = document.getElementById('ai-chat-response');
    chatResponse.textContent = '正在思考...';
    chatResponse.className = 'chat-response loading';
    chatResponse.style.display = 'block';
    
    const sendBtn = document.getElementById('btn-ai-chat');
    sendBtn.disabled = true;
    
    try {
      // 检查 API
      const settings = await chrome.storage.local.get(['apiKey']);
      
      if (!settings.apiKey) {
        // 本地处理简单命令
        this.handleLocalCommand(message);
        input.value = '';
        return;
      }
      
      // 构建对话 prompt
      const currentFields = this.fields.map(f => `${f.name}(${f.type})`).join(', ');
      const prompt = `当前数据字段：${currentFields}

用户请求：${message}

请根据用户请求修改字段列表，返回 JSON 格式（不要 markdown 代码块）：
{
  "action": "add|remove|modify|replace",
  "fields": [{"name": "字段名", "type": "类型", "selector": "选择器"}],
  "response": "给用户的回复"
}`;

      const response = await chrome.runtime.sendMessage({
        action: 'AI_ANALYZE',
        data: { prompt }
      });
      
      if (response.success) {
        const result = this.parseAIChatResult(response.data);
        this.applyFieldChanges(result);
        chatResponse.textContent = `🤖 ${result.response || '已更新字段'}`;
        chatResponse.className = 'chat-response';
      } else {
        throw new Error(response.error);
      }
      
      input.value = '';
      
    } catch (error) {
      chatResponse.textContent = `❌ ${error.message}`;
      chatResponse.className = 'chat-response error';
    } finally {
      sendBtn.disabled = false;
    }
  }
  
  /**
   * 本地处理简单命令
   */
  handleLocalCommand(message) {
    const chatResponse = document.getElementById('ai-chat-response');
    const lowerMsg = message.toLowerCase();
    
    if (lowerMsg.includes('添加') || lowerMsg.includes('add')) {
      // 提取字段名
      const match = message.match(/[添加增加新建add]\s*[一个]?\s*(.+?)\s*[字段field]?$/i);
      if (match) {
        this.addField(match[1], 'text');
        chatResponse.textContent = `✅ 已添加字段「${match[1]}」`;
        chatResponse.className = 'chat-response';
        return;
      }
    }
    
    if (lowerMsg.includes('删除') || lowerMsg.includes('移除') || lowerMsg.includes('remove')) {
      const match = message.match(/[删除移除remove]\s*(.+?)\s*[字段field]?$/i);
      if (match) {
        const fieldName = match[1];
        const field = this.fields.find(f => f.name.includes(fieldName));
        if (field) {
          this.removeField(field.id);
          chatResponse.textContent = `✅ 已删除字段「${field.name}」`;
          chatResponse.className = 'chat-response';
          return;
        }
      }
    }
    
    chatResponse.textContent = '💡 提示：请在设置中配置 API Key 以使用完整的 AI 对话功能。\n目前支持简单命令如「添加价格字段」「删除图片字段」';
    chatResponse.className = 'chat-response';
    chatResponse.style.display = 'block';
  }
  
  /**
   * 解析 AI 对话结果
   */
  parseAIChatResult(aiResponse) {
    try {
      let jsonStr = aiResponse;
      const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonStr = jsonMatch[0];
      }
      return JSON.parse(jsonStr);
    } catch {
      return { response: aiResponse };
    }
  }
  
  /**
   * 应用字段更改
   */
  applyFieldChanges(result) {
    if (!result.fields) return;
    
    switch (result.action) {
      case 'add':
        result.fields.forEach(f => {
          this.addField(f.name, f.type, f.selector ? [f.selector] : []);
        });
        break;
        
      case 'remove':
        result.fields.forEach(f => {
          const field = this.fields.find(ff => ff.name === f.name);
          if (field) this.removeField(field.id);
        });
        break;
        
      case 'replace':
        this.fields = result.fields.map((f, i) => ({
          id: `field-${Date.now()}-${i}`,
          name: f.name,
          type: f.type || 'text',
          selectors: f.selector ? [f.selector] : []
        }));
        this.renderFields();
        break;
        
      case 'modify':
      default:
        // 智能合并
        result.fields.forEach(f => {
          const existing = this.fields.find(ff => ff.name === f.name);
          if (existing) {
            existing.type = f.type || existing.type;
            if (f.selector) existing.selectors = [f.selector];
          } else {
            this.addField(f.name, f.type, f.selector ? [f.selector] : []);
          }
        });
        break;
    }
  }
  
  /**
   * 添加字段
   */
  addField(name = '', type = 'text', selectors = []) {
    const fieldId = `field-${Date.now()}`;
    this.fields.push({ id: fieldId, name, type, selectors });
    this.renderFields();
  }
  
  /**
   * 渲染字段列表
   */
  renderFields() {
    const container = document.getElementById('fields-container');
    
    if (this.fields.length === 0) {
      container.innerHTML = '<p class="empty-hint">暂无字段，请先进行 AI 分析</p>';
      return;
    }
    
    container.innerHTML = this.fields.map((field, index) => `
      <div class="field-item" data-id="${field.id}">
        <input type="text" 
               value="${field.name}" 
               placeholder="字段名称"
               onchange="sidebarController.updateFieldName('${field.id}', this.value)" />
        <select onchange="sidebarController.updateFieldType('${field.id}', this.value)">
          <option value="text" ${field.type === 'text' ? 'selected' : ''}>文本</option>
          <option value="number" ${field.type === 'number' ? 'selected' : ''}>数值</option>
          <option value="link" ${field.type === 'link' ? 'selected' : ''}>链接</option>
          <option value="media" ${field.type === 'media' ? 'selected' : ''}>媒体</option>
          <option value="time" ${field.type === 'time' ? 'selected' : ''}>时间</option>
          <option value="identifier" ${field.type === 'identifier' ? 'selected' : ''}>标识</option>
        </select>
        <button class="btn-edit-selector" onclick="sidebarController.editFieldSelector('${field.id}')" title="编辑选择器">
          ⚙️
        </button>
        <button class="btn-remove" onclick="sidebarController.removeField('${field.id}')" title="删除">
          ✕
        </button>
      </div>
    `).join('');
  }
  
  /**
   * 更新字段名称
   */
  updateFieldName(fieldId, name) {
    const field = this.fields.find(f => f.id === fieldId);
    if (field) field.name = name;
  }
  
  /**
   * 更新字段类型
   */
  updateFieldType(fieldId, type) {
    const field = this.fields.find(f => f.id === fieldId);
    if (field) field.type = type;
  }
  
  /**
   * 移除字段
   */
  removeField(fieldId) {
    this.fields = this.fields.filter(f => f.id !== fieldId);
    this.renderFields();
  }
  
  /**
   * 编辑字段选择器
   */
  editFieldSelector(fieldId) {
    const field = this.fields.find(f => f.id === fieldId);
    if (field) {
      this.selectorEditor.show(field.name, { selectors: field.selectors });
    }
  }
  
  /**
   * 更新字段选择器
   */
  updateFieldSelectors(fieldName, selectors) {
    const field = this.fields.find(f => f.name === fieldName);
    if (field) {
      field.selectors = selectors;
    }
  }
  
  /**
   * 测试选择器
   */
  async testSelector(selector) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'TEST_SELECTOR',
        data: { selector }
      });
      
      if (response.success) {
        alert(`找到 ${response.data.count} 个匹配元素\n${response.data.firstText || ''}`);
      }
    } catch (error) {
      console.error('Test failed:', error);
    }
  }
  
  /**
   * 开始字段选择
   */
  async startFieldSelection(fieldName) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'START_ELEMENT_PICKER'
      });
      
      if (response.success) {
        this.selectorEditor.setManualSelector(response.data.selector);
      }
    } catch (error) {
      console.error('Field selection failed:', error);
    }
  }
  
  /**
   * 切换步骤
   */
  goToStep(step) {
    this.currentStep = step;
    
    // 更新步骤指示器
    document.querySelectorAll('.step').forEach((el, i) => {
      el.classList.remove('active', 'completed');
      if (i + 1 < step) el.classList.add('completed');
      if (i + 1 === step) el.classList.add('active');
    });
    
    // 显示对应内容
    document.querySelectorAll('.step-content').forEach((el, i) => {
      el.classList.remove('active');
      if (i + 1 === step) el.classList.add('active');
    });
    
    // 步骤特定操作
    // 注意：步骤 2 的数据提取由 startScraping() 触发
    if (step === 3) {
      this.updateExportStats();
    }
  }
  
  /**
   * 预览数据
   */
  async previewData() {
    const thead = document.querySelector('#preview-table thead');
    const tbody = document.querySelector('#preview-table tbody');
    const reportDiv = document.getElementById('extraction-report');
    
    const fieldNames = this.fields.map(f => f.name).filter(n => n);
    
    // 表头
    thead.innerHTML = `<tr>${fieldNames.map(n => `<th>${n}</th>`).join('')}</tr>`;
    tbody.innerHTML = '<tr><td colspan="' + fieldNames.length + '">正在提取数据...</td></tr>';
    
    try {
      // 构建字段配置
      const fieldsConfig = {};
      this.fields.forEach(f => {
        if (f.name) {
          // 根据字段类型生成智能默认选择器
          let defaultSelectors = [];
          if (f.type === 'link') {
            defaultSelectors = ['a[href]', '[href]', `[class*="link"]`, `[class*="url"]`];
          } else if (f.type === 'media') {
            defaultSelectors = ['img[src]', 'img[data-src]', 'video[src]', '[class*="image"]', '[class*="img"]'];
          } else if (f.type === 'time') {
            defaultSelectors = ['time', '[datetime]', '[class*="date"]', '[class*="time"]'];
          } else if (f.type === 'number') {
            defaultSelectors = [`[class*="price"]`, `[class*="amount"]`, `[class*="num"]`, `[class*="count"]`];
          } else {
            // 文本类型的默认选择器
            defaultSelectors = [
              'h1', 'h2', 'h3', 'h4',
              `[class*="title"]`, `[class*="name"]`, 
              `[class*="text"]`, `[class*="content"]`,
              'p', 'span'
            ];
          }
          
          fieldsConfig[f.name] = {
            selectors: f.selectors.length > 0 ? f.selectors : defaultSelectors,
            extractType: f.type === 'link' || f.type === 'media' ? 'attribute' : 'text',
            fieldType: f.type
          };
        }
      });
      
      console.log('[Preview] fieldsConfig:', fieldsConfig);
      console.log('[Preview] containerSelector:', this.containerSelector);
      
      // 提取数据
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'EXTRACT_DATA',
        data: {
          containerSelector: this.containerSelector,
          fieldsConfig
        }
      });
      
      if (response.success && response.data.length > 0) {
        this.extractedData = response.data;
        
        // 渲染表格
        tbody.innerHTML = response.data.slice(0, 10).map(row => 
          `<tr>${fieldNames.map(name => 
            `<td>${this.escapeHtml(this.truncate(row[name] || '', 30))}</td>`
          ).join('')}</tr>`
        ).join('');
        
        if (response.data.length > 10) {
          tbody.innerHTML += `<tr><td colspan="${fieldNames.length}" style="text-align:center;color:#666;">... 共 ${response.data.length} 条数据</td></tr>`;
        }
        
        // 简单报告
        const successCount = fieldNames.filter(name => 
          response.data.some(row => row[name])
        ).length;
        
        reportDiv.innerHTML = `
          <div class="report-summary">
            <span class="stat-item stat-success">✅ ${successCount} 个字段提取成功</span>
            <span class="stat-item">${response.data.length} 条数据</span>
          </div>
        `;
        
      } else {
        tbody.innerHTML = '<tr><td colspan="' + fieldNames.length + '">未能提取到数据</td></tr>';
        reportDiv.innerHTML = '<div class="report-summary"><span class="stat-item stat-failed">❌ 提取失败</span></div>';
      }
      
    } catch (error) {
      console.error('Preview failed:', error);
      tbody.innerHTML = '<tr><td colspan="' + fieldNames.length + '">提取出错: ' + error.message + '</td></tr>';
    }
  }
  
  /**
   * 更新导出统计
   */
  updateExportStats() {
    const fieldNames = this.fields.map(f => f.name).filter(n => n);
    document.getElementById('total-rows').textContent = this.extractedData.length;
    document.getElementById('total-fields').textContent = fieldNames.length;
  }
  
  /**
   * 导出为 JSON
   */
  exportAsJSON() {
    if (this.extractedData.length === 0) {
      alert('暂无数据可导出');
      return;
    }
    
    const jsonStr = JSON.stringify(this.extractedData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    this.downloadFile(blob, `data-${this.getTimestamp()}.json`);
  }
  
  /**
   * 导出为 CSV
   */
  exportAsCSV() {
    if (this.extractedData.length === 0) {
      alert('暂无数据可导出');
      return;
    }
    
    const fieldNames = this.fields.map(f => f.name).filter(n => n);
    const rows = [];
    
    rows.push(fieldNames.map(name => this.escapeCSV(name)).join(','));
    
    for (const row of this.extractedData) {
      const values = fieldNames.map(name => this.escapeCSV(row[name] ?? ''));
      rows.push(values.join(','));
    }
    
    const csvContent = '\uFEFF' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    this.downloadFile(blob, `data-${this.getTimestamp()}.csv`);
  }
  
  /**
   * CSV 值转义
   */
  escapeCSV(value) {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('\n') || str.includes('"')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }
  
  /**
   * HTML 转义
   */
  escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
  
  /**
   * 截断文本
   */
  truncate(str, maxLength) {
    if (!str) return '';
    if (str.length <= maxLength) return str;
    return str.substring(0, maxLength) + '...';
  }
  
  /**
   * 下载文件
   */
  downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
  
  /**
   * 获取时间戳
   */
  getTimestamp() {
    const now = new Date();
    return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  }
  
  /**
   * 重置任务
   */
  resetTask() {
    if (this.extractedData.length > 0 && !confirm('确定要开始新任务吗？当前数据将被清空。')) {
      return;
    }
    
    this.fields = [];
    this.containerSelector = null;
    this.extractedData = [];
    document.getElementById('user-intent').value = '';
    document.getElementById('before-analysis').style.display = 'block';
    document.getElementById('after-analysis').style.display = 'none';
    document.getElementById('ai-chat-response').style.display = 'none';
    this.goToStep(1);
  }
}

// 创建全局实例
window.sidebarController = new SidebarController();
