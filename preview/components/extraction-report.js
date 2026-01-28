// preview/components/extraction-report.js

/**
 * 提取报告组件
 * 显示每个字段的选择器使用情况和稳定性
 */
export class ExtractionReport {
  constructor(container) {
    this.container = container;
    this.reportData = [];
  }
  
  /**
   * 设置报告数据
   * @param {Array} reportData - 提取报告数组
   */
  setData(reportData) {
    this.reportData = reportData;
    this.render();
  }
  
  /**
   * 渲染报告
   */
  render() {
    if (this.reportData.length === 0) {
      this.container.innerHTML = '<div class="report-empty">暂无提取报告</div>';
      return;
    }
    
    const stats = this.calculateStats();
    
    this.container.innerHTML = `
      <div class="extraction-report">
        <div class="report-header">
          <h4>📊 提取报告</h4>
          <div class="report-summary">
            <span class="stat-success">✅ ${stats.success}</span>
            <span class="stat-fallback">⚠️ ${stats.fallback}</span>
            <span class="stat-failed">❌ ${stats.failed}</span>
          </div>
        </div>
        
        <div class="report-list">
          ${this.reportData.map(item => this.renderReportItem(item)).join('')}
        </div>
        
        ${stats.failed > 0 ? this.renderFailedWarning() : ''}
      </div>
    `;
  }
  
  /**
   * 渲染单个报告项
   */
  renderReportItem(item) {
    const { field, value, usedSelector, stability, status } = item;
    
    let statusIcon, statusClass, statusText;
    
    switch (status) {
      case 'success':
        statusIcon = '✅';
        statusClass = 'status-success';
        statusText = '成功';
        break;
      case 'fallback':
        statusIcon = '⚠️';
        statusClass = 'status-fallback';
        statusText = '回退';
        break;
      case 'failed':
        statusIcon = '❌';
        statusClass = 'status-failed';
        statusText = '失败';
        break;
      default:
        statusIcon = '❓';
        statusClass = 'status-unknown';
        statusText = '未知';
    }
    
    const stabilityBadge = stability 
      ? `<span class="stability-badge stability-${stability}">${this.getStabilityLabel(stability)}</span>`
      : '';
    
    return `
      <div class="report-item ${statusClass}">
        <div class="report-item-header">
          <span class="report-icon">${statusIcon}</span>
          <span class="report-field">${this.escapeHtml(field)}</span>
          ${stabilityBadge}
        </div>
        
        <div class="report-item-detail">
          ${usedSelector 
            ? `<code class="used-selector">${this.escapeHtml(usedSelector)}</code>`
            : '<span class="no-selector">所有选择器均失败</span>'
          }
        </div>
        
        ${value 
          ? `<div class="report-item-value">
              <span class="value-label">提取值:</span>
              <span class="value-content">${this.escapeHtml(this.truncate(value, 50))}</span>
            </div>`
          : ''
        }
      </div>
    `;
  }
  
  /**
   * 渲染失败警告
   */
  renderFailedWarning() {
    return `
      <div class="report-warning">
        <p>⚠️ 部分字段提取失败，您可以：</p>
        <ul>
          <li>点击字段旁的编辑按钮手动修改选择器</li>
          <li>使用"手动选择"功能从页面中选取元素</li>
        </ul>
      </div>
    `;
  }
  
  /**
   * 计算统计数据
   */
  calculateStats() {
    return {
      success: this.reportData.filter(i => i.status === 'success').length,
      fallback: this.reportData.filter(i => i.status === 'fallback').length,
      failed: this.reportData.filter(i => i.status === 'failed').length
    };
  }
  
  /**
   * 获取稳定性标签
   */
  getStabilityLabel(stability) {
    const labels = {
      'highest': '最高',
      'high': '高',
      'medium-high': '中高',
      'medium': '中',
      'low': '低'
    };
    return labels[stability] || stability;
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
   * HTML 转义
   */
  escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
}
