// sidebar/components/selector-editor.js

/**
 * 选择器编辑器组件
 * 允许用户查看、编辑和测试 CSS 选择器
 */
export class SelectorEditor {
  constructor(container, options = {}) {
    this.container = container;
    this.onSave = options.onSave || (() => {});
    this.onTest = options.onTest || (() => {});
    this.onManualSelect = options.onManualSelect || (() => {});
    
    this.currentField = null;
    this.selectors = [];
    
    this.render();
    this.bindEvents();
  }
  
  /**
   * 渲染编辑器
   */
  render() {
    this.container.innerHTML = `
      <div class="selector-editor">
        <div class="selector-editor-header">
          <h4 class="selector-editor-title">选择器编辑器</h4>
          <button class="btn-close" id="btn-close-editor">×</button>
        </div>
        
        <div class="selector-editor-body">
          <div class="field-name-row">
            <label>字段名称</label>
            <input type="text" id="field-name-input" readonly />
          </div>
          
          <div class="selectors-list" id="selectors-list">
            <!-- 选择器列表将动态生成 -->
          </div>
          
          <div class="add-selector-row">
            <input type="text" 
                   id="new-selector-input" 
                   placeholder="输入新的 CSS 选择器" />
            <button class="btn-add" id="btn-add-selector">添加</button>
          </div>
          
          <div class="manual-select-row">
            <button class="btn-manual" id="btn-manual-select">
              🎯 手动选择元素
            </button>
          </div>
        </div>
        
        <div class="selector-editor-footer">
          <button class="btn-secondary" id="btn-cancel-editor">取消</button>
          <button class="btn-primary" id="btn-save-selectors">保存</button>
        </div>
      </div>
    `;
  }
  
  /**
   * 绑定事件
   */
  bindEvents() {
    // 关闭按钮
    this.container.querySelector('#btn-close-editor')
      .addEventListener('click', () => this.hide());
    
    this.container.querySelector('#btn-cancel-editor')
      .addEventListener('click', () => this.hide());
    
    // 保存按钮
    this.container.querySelector('#btn-save-selectors')
      .addEventListener('click', () => this.save());
    
    // 添加选择器
    this.container.querySelector('#btn-add-selector')
      .addEventListener('click', () => this.addSelector());
    
    // 手动选择
    this.container.querySelector('#btn-manual-select')
      .addEventListener('click', () => this.onManualSelect(this.currentField));
    
    // 回车添加选择器
    this.container.querySelector('#new-selector-input')
      .addEventListener('keypress', (e) => {
        if (e.key === 'Enter') this.addSelector();
      });
  }
  
  /**
   * 显示编辑器
   * @param {string} fieldName - 字段名称
   * @param {Object} fieldConfig - 字段配置
   */
  show(fieldName, fieldConfig) {
    this.currentField = fieldName;
    this.selectors = [...(fieldConfig.selectors || [])];
    
    this.container.querySelector('#field-name-input').value = fieldName;
    this.renderSelectorsList();
    
    this.container.style.display = 'block';
  }
  
  /**
   * 隐藏编辑器
   */
  hide() {
    this.container.style.display = 'none';
    this.currentField = null;
    this.selectors = [];
  }
  
  /**
   * 渲染选择器列表
   */
  renderSelectorsList() {
    const listContainer = this.container.querySelector('#selectors-list');
    
    if (this.selectors.length === 0) {
      listContainer.innerHTML = '<div class="empty-message">暂无选择器</div>';
      return;
    }
    
    listContainer.innerHTML = this.selectors.map((selector, index) => `
      <div class="selector-item" data-index="${index}">
        <span class="selector-priority">${index + 1}</span>
        <input type="text" 
               class="selector-input" 
               value="${this.escapeHtml(selector)}" 
               data-index="${index}" />
        <button class="btn-test" data-index="${index}" title="测试选择器">
          🔍
        </button>
        <button class="btn-up" data-index="${index}" title="上移" ${index === 0 ? 'disabled' : ''}>
          ↑
        </button>
        <button class="btn-down" data-index="${index}" title="下移" ${index === this.selectors.length - 1 ? 'disabled' : ''}>
          ↓
        </button>
        <button class="btn-delete" data-index="${index}" title="删除">
          🗑️
        </button>
      </div>
    `).join('');
    
    // 绑定列表项事件
    this.bindSelectorItemEvents(listContainer);
  }
  
  /**
   * 绑定选择器列表项事件
   */
  bindSelectorItemEvents(listContainer) {
    // 测试按钮
    listContainer.querySelectorAll('.btn-test').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        this.onTest(this.selectors[index]);
      });
    });
    
    // 上移按钮
    listContainer.querySelectorAll('.btn-up').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        if (index > 0) {
          [this.selectors[index], this.selectors[index - 1]] = 
            [this.selectors[index - 1], this.selectors[index]];
          this.renderSelectorsList();
        }
      });
    });
    
    // 下移按钮
    listContainer.querySelectorAll('.btn-down').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        if (index < this.selectors.length - 1) {
          [this.selectors[index], this.selectors[index + 1]] = 
            [this.selectors[index + 1], this.selectors[index]];
          this.renderSelectorsList();
        }
      });
    });
    
    // 删除按钮
    listContainer.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.dataset.index);
        this.selectors.splice(index, 1);
        this.renderSelectorsList();
      });
    });
    
    // 输入框编辑
    listContainer.querySelectorAll('.selector-input').forEach(input => {
      input.addEventListener('change', (e) => {
        const index = parseInt(e.target.dataset.index);
        this.selectors[index] = e.target.value;
      });
    });
  }
  
  /**
   * 添加新选择器
   */
  addSelector() {
    const input = this.container.querySelector('#new-selector-input');
    const selector = input.value.trim();
    
    if (!selector) return;
    
    // 验证选择器语法
    try {
      document.querySelector(selector);
    } catch (error) {
      alert('无效的 CSS 选择器');
      return;
    }
    
    this.selectors.push(selector);
    this.renderSelectorsList();
    input.value = '';
  }
  
  /**
   * 设置新选择器（从手动选择回调）
   * @param {string} selector
   */
  setManualSelector(selector) {
    if (selector && !this.selectors.includes(selector)) {
      // 添加到列表开头（最高优先级）
      this.selectors.unshift(selector);
      this.renderSelectorsList();
    }
  }
  
  /**
   * 保存选择器
   */
  save() {
    this.onSave(this.currentField, this.selectors);
    this.hide();
  }
  
  /**
   * HTML 转义
   */
  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
}
