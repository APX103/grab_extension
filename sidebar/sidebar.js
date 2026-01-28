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
    
    // 步骤导航
    document.getElementById('btn-next-1')?.addEventListener('click', () => this.goToStep(2));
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
      // 1. 获取页面信息
      this.updateAnalysisStatus('正在获取页面结构...');
      const pageInfo = await this.getPageInfo();
      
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
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tab.id, {
      action: 'ANALYZE_DOM_STRUCTURE'
    });
    return response.data;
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
    // 选择最可能的列表
    const bestList = domAnalysis.lists?.[0] || {
      selector: 'body',
      count: 1,
      sampleFields: []
    };
    
    // 推断字段
    const fields = bestList.sampleFields?.slice(0, 6) || [
      { name: '标题', type: 'text', selector: 'h1, h2, h3, [class*="title"]' },
      { name: '链接', type: 'link', selector: 'a[href]' },
      { name: '图片', type: 'media', selector: 'img[src]' }
    ];
    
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
    // 保存容器选择器
    this.containerSelector = result.containerSelector;
    
    // 显示检测到的列表
    document.getElementById('detected-selector').textContent = result.containerSelector;
    document.getElementById('detected-count').textContent = `找到 ${result.containerCount} 个数据项`;
    
    // 设置字段
    this.fields = result.fields.map((f, i) => ({
      id: `field-${Date.now()}-${i}`,
      name: f.name,
      type: f.type || 'text',
      selectors: f.selector ? [f.selector] : []
    }));
    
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
    alert(`分析失败: ${message}\n\n请确保：\n1. 已在设置中配置 API Key\n2. 网络连接正常\n3. 页面已完全加载`);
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
    if (step === 2) {
      this.previewData();
    }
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
          fieldsConfig[f.name] = {
            selectors: f.selectors.length > 0 ? f.selectors : [`[class*="${f.name}"]`, `[id*="${f.name}"]`],
            extractType: f.type === 'link' || f.type === 'media' ? 'attribute' : 'text',
            fieldType: f.type
          };
        }
      });
      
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
