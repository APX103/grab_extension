// sidebar/settings.js

/**
 * 设置页面控制器
 */
class SettingsController {
  constructor() {
    this.init();
  }
  
  async init() {
    await this.loadSettings();
    this.bindEvents();
  }
  
  /**
   * 加载已保存的设置
   */
  async loadSettings() {
    try {
      const result = await chrome.storage.local.get([
        'apiProvider',
        'apiEndpoint', 
        'apiKey',
        'apiModel',
        'autoDetectList',
        'showStability',
        'saveHistory'
      ]);
      
      if (result.apiProvider) {
        document.getElementById('api-provider').value = result.apiProvider;
      }
      if (result.apiEndpoint) {
        document.getElementById('api-endpoint').value = result.apiEndpoint;
      }
      if (result.apiKey) {
        document.getElementById('api-key').value = result.apiKey;
      }
      if (result.apiModel) {
        document.getElementById('api-model').value = result.apiModel;
      }
      
      // 复选框
      document.getElementById('auto-detect-list').checked = result.autoDetectList !== false;
      document.getElementById('show-stability').checked = result.showStability !== false;
      document.getElementById('save-history').checked = result.saveHistory !== false;
      
    } catch (error) {
      console.error('加载设置失败:', error);
    }
  }
  
  /**
   * 绑定事件
   */
  bindEvents() {
    // 切换 API Key 可见性
    document.getElementById('btn-toggle-key').addEventListener('click', () => {
      const input = document.getElementById('api-key');
      const btn = document.getElementById('btn-toggle-key');
      if (input.type === 'password') {
        input.type = 'text';
        btn.textContent = '🙈';
      } else {
        input.type = 'password';
        btn.textContent = '👁️';
      }
    });
    
    // API 提供商切换
    document.getElementById('api-provider').addEventListener('change', (e) => {
      this.onProviderChange(e.target.value);
    });
    
    // 测试连接
    document.getElementById('btn-test-api').addEventListener('click', () => {
      this.testApiConnection();
    });
    
    // 保存设置
    document.getElementById('btn-save-api').addEventListener('click', () => {
      this.saveSettings();
    });
    
    // 复选框自动保存
    ['auto-detect-list', 'show-stability', 'save-history'].forEach(id => {
      document.getElementById(id).addEventListener('change', () => {
        this.saveSettings();
      });
    });
  }
  
  /**
   * API 提供商切换
   */
  onProviderChange(provider) {
    const endpointInput = document.getElementById('api-endpoint');
    const modelSelect = document.getElementById('api-model');
    
    const configs = {
      zhipu: {
        endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
        models: [
          { value: 'glm-4-flash', label: 'GLM-4-Flash (快速)' },
          { value: 'glm-4', label: 'GLM-4 (标准)' },
          { value: 'glm-4-plus', label: 'GLM-4-Plus (增强)' }
        ]
      },
      openai: {
        endpoint: 'https://api.openai.com/v1/chat/completions',
        models: [
          { value: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo' },
          { value: 'gpt-4', label: 'GPT-4' },
          { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' }
        ]
      },
      custom: {
        endpoint: '',
        models: [
          { value: 'custom', label: '自定义模型' }
        ]
      }
    };
    
    const config = configs[provider] || configs.zhipu;
    endpointInput.value = config.endpoint;
    
    modelSelect.innerHTML = config.models.map(m => 
      `<option value="${m.value}">${m.label}</option>`
    ).join('');
  }
  
  /**
   * 测试 API 连接
   */
  async testApiConnection() {
    const resultDiv = document.getElementById('api-test-result');
    const apiKey = document.getElementById('api-key').value.trim();
    const apiEndpoint = document.getElementById('api-endpoint').value.trim();
    const apiModel = document.getElementById('api-model').value;
    
    if (!apiKey) {
      this.showTestResult('error', '请先输入 API Key');
      return;
    }
    
    if (!apiEndpoint) {
      this.showTestResult('error', '请先输入 API 地址');
      return;
    }
    
    this.showTestResult('loading', '正在测试连接...');
    
    try {
      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: apiModel,
          messages: [
            { role: 'user', content: '你好，请回复"连接成功"四个字。' }
          ],
          max_tokens: 20
        })
      });
      
      if (response.ok) {
        const data = await response.json();
        const reply = data.choices?.[0]?.message?.content || '已收到响应';
        this.showTestResult('success', `✅ 连接成功！API 响应: "${reply.substring(0, 50)}"`);
      } else {
        const errorData = await response.json().catch(() => ({}));
        const errorMsg = errorData.error?.message || response.statusText || '未知错误';
        this.showTestResult('error', `❌ 连接失败: ${errorMsg}`);
      }
    } catch (error) {
      this.showTestResult('error', `❌ 连接失败: ${error.message}`);
    }
  }
  
  /**
   * 显示测试结果
   */
  showTestResult(type, message) {
    const resultDiv = document.getElementById('api-test-result');
    resultDiv.className = `test-result ${type}`;
    resultDiv.textContent = message;
    resultDiv.style.display = 'block';
  }
  
  /**
   * 保存设置
   */
  async saveSettings() {
    const settings = {
      apiProvider: document.getElementById('api-provider').value,
      apiEndpoint: document.getElementById('api-endpoint').value.trim(),
      apiKey: document.getElementById('api-key').value.trim(),
      apiModel: document.getElementById('api-model').value,
      autoDetectList: document.getElementById('auto-detect-list').checked,
      showStability: document.getElementById('show-stability').checked,
      saveHistory: document.getElementById('save-history').checked
    };
    
    try {
      await chrome.storage.local.set(settings);
      
      // 通知 background 更新设置
      chrome.runtime.sendMessage({
        action: 'SETTINGS_UPDATED',
        data: settings
      });
      
      // 显示保存成功提示
      const btn = document.getElementById('btn-save-api');
      const originalText = btn.textContent;
      btn.textContent = '✅ 已保存';
      btn.disabled = true;
      
      setTimeout(() => {
        btn.textContent = originalText;
        btn.disabled = false;
      }, 1500);
      
    } catch (error) {
      console.error('保存设置失败:', error);
      alert('保存失败: ' + error.message);
    }
  }
}

// 启动
new SettingsController();
