# 智能网页爬取助手 - 详细设计方案

**版本**: v1.1.0
**日期**: 2026-01-27
**状态**: 设计阶段

---

## 一、产品概述

### 1.1 核心理念

智能网页爬取助手是一款基于 AI 大语言模型的 Chrome 浏览器扩展，让普通用户通过自然语言描述即可从任意网页提取结构化数据。

### 1.2 关键改进

本版本引入**两步式智能工作流**，让用户在数据提取前有更精确的控制：

1. **第一步**：AI 推荐表头 → 用户编辑确认
2. **第二步**：预览提取 → 全量采集 → 浏览导出

### 1.3 目标用户

- 运营人员：采集竞品价格、商品信息
- 市场研究员：批量收集行业数据
- 内容创作者：整理素材、收集参考资料
- 数据分析师：快速获取网页数据用于分析
- 个人用户：收藏商品清单、整理信息

---

## 二、用户工作流程

### 2.1 完整流程图

```
┌──────────────────────────────────────────────────────────────┐
│                       阶段一：页面分析                          │
├──────────────────────────────────────────────────────────────┤
│ 1. 用户在侧边栏输入自然语言描述（如"提取商品信息"）                  │
│ 2. 点击"获取当前页面"                                           │
│ 3. AI 分析 DOM 结构 + 用户意图                                  │
│ 4. AI 推荐表头列表                                             │
└──────────────────────────────────────────────────────────────┘
                              ↓
┌──────────────────────────────────────────────────────────────┐
│                       阶段二：表头编辑                          │
├──────────────────────────────────────────────────────────────┤
│ 5. 侧边栏显示表头编辑器                                         │
│ 6. 用户可以：重命名、删除、添加新字段                              │
│ 7. 确认后点击"开始预览"                                         │
└──────────────────────────────────────────────────────────────┘
                              ↓
┌──────────────────────────────────────────────────────────────┐
│                       阶段三：预览提取                        │
├──────────────────────────────────────────────────────────────┤
│ 8. AI 根据表头生成 CSS 选择器                                │
│ 9. 提取前 10 条数据                                          │
│ 10. 在新标签页打开预览表格                                   │
│ 11. 用户查看数据质量，可返回修改表头                         │
└──────────────────────────────────────────────────────────────┘
                              ↓
┌──────────────────────────────────────────────────────────────┐
│                       阶段四：全量采集                        │
├──────────────────────────────────────────────────────────────┤
│ 12. 用户点击"继续采集全部"                                   │
│ 13. AI 检测是否有更多数据（滚动/翻页）                       │
│ 14. 每次加载一页数据后询问："检测到还有 X 条，是否继续？"    │
│ 15. 用户选择：继续 / 停止 / 全部采集                         │
│ 16. 采集完成，表格显示完整数据集，支持分页浏览               │
└──────────────────────────────────────────────────────────────┘
                              ↓
┌──────────────────────────────────────────────────────────────┐
│                       阶段五：数据导出                        │
├──────────────────────────────────────────────────────────────┤
│ 17. 用户点击"导出"按钮                                       │
│ 18. 选择格式：JSON 或 CSV                                    │
│ 19. 浏览器下载文件                                           │
└──────────────────────────────────────────────────────────────┘
```

---

## 三、技术架构

### 3.1 技术栈

| 技术 | 版本/说明 |
|------|----------|
| **前端框架** | 原生 HTML + CSS + JavaScript（ES6+） |
| **Chrome Extension API** | Manifest V3 |
| **AI 服务** | 智谱 AI API（glm-4-flash / glm-4） |
| **数据存储** | chrome.storage.local（配置）、chrome.storage.session（临时数据） |
| **构建工具** | 无需构建，直接打包 |

### 3.2 扩展组件结构

```
smart-web-scraper/
├── manifest.json              # 扩展配置文件
├── icons/                     # 扩展图标
│   ├── icon16.png
│   ├── icon48.png
│   ├── icon128.png
│
├── sidebar/                   # 侧边栏面板
│   ├── sidebar.html           # 侧边栏 HTML
│   ├── sidebar.css            # 侧边栏样式
│   └── sidebar.js             # 侧边栏逻辑
│
├── content/                   # 内容脚本
│   └── content.js             # 注入到网页的脚本
│
├── background/                # 后台服务
│   └── background.js          # Service Worker
│
├── preview/                   # 数据预览页面
│   ├── preview.html           # 预览页面 HTML
│   ├── preview.css            # 预览页面样式
│   └── preview.js             # 预览页面逻辑
│
├── shared/                    # 共享代码
│   ├── api.js                 # AI API 调用
│   ├── storage.js             # 存储管理
│   ├── utils.js               # 工具函数
│   └── constants.js           # 常量定义
│
└── options/                   # 设置页面
    ├── options.html
    ├── options.css
    └── options.js
```

### 3.3 组件职责

#### 1. 侧边栏面板 (sidebar/)

**功能**：
- 显示用户界面
- 自然语言输入框
- 表头编辑器（可增删改）
- 实时状态显示
- 与 background 通信

**主要 UI**：
```
┌─────────────────────────────────────┐
│ 智能网页爬取助手  🔧                │
├─────────────────────────────────────┤
│                                     │
│ 📝 描述需求                         │
│ ┌───────────────────────────────┐   │
│ │ 提取商品信息                   │   │
│ └───────────────────────────────┘   │
│                                     │
│ [获取当前页面]                       │
│                                     │
├─────────────────────────────────────┤
│ 📋 AI 推荐的表头字段                │
├─────────────────────────────────────┤
│ [✏️] 商品名称        [🗑️]          │
│ [✏️] 价格            [🗑️]          │
│ [✏️] 商品链接        [🗑️]          │
│ [✏️] 图片URL         [🗑️]          │
│                                     │
│ [+ 添加新字段]                       │
│ [恢复AI推荐]                         │
│                                     │
│ [开始预览 →]                         │
├─────────────────────────────────────┤
│ 状态：✓ 已识别 24 个商品             │
└─────────────────────────────────────┘
```

#### 2. 内容脚本 (content/)

**功能**：
- 注入到目标网页
- DOM 结构分析和捕获
- 执行 CSS 选择器提取数据
- 自动滚动页面触发懒加载
- 自动点击"下一页"按钮
- 将提取的数据发送回扩展

#### 3. 后台服务 (background/)

**功能**：
- 协调各组件间的通信
- 管理提取任务的状态机
- 与 AI API 通信
- 存储临时会话数据

#### 4. 数据预览页面 (preview/)

**功能**：
- 独立的 HTML 页面，在新标签页打开
- 表格展示数据（支持分页）
- 数据操作（删除单行）
- 导出功能（JSON/CSV）
- "继续采集"控制
- 实时更新数据

**主要 UI**：
```
┌───────────────────────────────────────────────────────────┐
│ 智能网页爬取助手 - 数据预览                  [导出] [关闭]│
├───────────────────────────────────────────────────────────┤
│                                                           │
│ 📊 已采集 156 条数据                   [继续采集全部]      │
│                                                           │
│ ┌───┬────────────┬────────┬────────────┬──────────────┐  │
│ │ # │ 商品名称   │ 价格   │ 链接       │ 操作         │  │
│ ├───┼────────────┼────────┼────────────┼──────────────┤  │
│ │ 1│ MALM 床架   │ $299   │ [查看]     │ [删除]       │  │
│ │ 2│ HEMNES 床架 │ $349   │ [查看]     │ [删除]       │  │
│ │ 3│ ...         │ ...    │ ...        │ ...          │  │
│ └───┴────────────┴────────┴────────────┴──────────────┘  │
│                                                           │
│                    [<] [1] [2] [3] [>]                   │
│                    共 156 条，第 1/4 页                   │
└───────────────────────────────────────────────────────────┘
```

#### 5. AI Agent 模块

**功能**：
- 分析页面结构
- 理解用户意图
- 生成表头推荐
- 为每个表头生成 CSS 选择器
- 智能回退机制

---

## 四、数据流与状态管理

### 4.1 数据流转过程

#### 步骤 1：页面捕获

```javascript
// 用户点击"获取当前页面"
User Action → Content Script 扫描 DOM
           → 提取关键结构信息
           → 发送给 Background
           → Background 调用 AI 分析
```

**捕获的数据结构**：
```json
{
  "url": "https://www.example.com/products",
  "title": "商品列表",
  "lists": [
    {
      "selector": ".product-card",
      "count": 24,
      "sampleData": {
        "title": "IKEA 床架",
        "price": "$299",
        "image": "https://..."
      }
    }
  ],
  "pagination": {
    "type": "button",  // 或 "scroll"
    "selector": ".next-page"
  }
}
```

#### 步骤 2：AI 推荐表头

**请求格式**：
```json
{
  "userIntent": "提取商品信息",
  "pageStructure": {
    "url": "https://...",
    "lists": [
      {
        "selector": ".product-card",
        "count": 24,
        "sampleFields": ["商品名", "价格", "图片"]
      }
    ]
  }
}
```

**AI 返回**：
```json
{
  "recommendedHeaders": [
    {
      "name": "商品名称",
      "selector": ".title",
      "confidence": 0.95
    },
    {
      "name": "价格",
      "selector": ".price",
      "confidence": 0.98
    },
    {
      "name": "图片链接",
      "selector": "img@src",
      "confidence": 0.90
    }
  ]
}
```

#### 步骤 3：表头编辑

```
用户在侧边栏修改表头
→ 状态保存在 chrome.storage.session
→ 用户点击"开始预览"
→ 触发预览提取任务
```

#### 步骤 4：预览提取

```javascript
// Background 通知 Content Script
{
  "action": "extract",
  "headers": ["商品名称", "价格", "图片链接"],
  "limit": 10,
  "selectors": {
    "商品名称": ".title",
    "价格": ".price",
    "图片链接": "img@src"
  }
}

// Content Script 执行
→ 使用 CSS 选择器提取前 10 条
→ 返回数据数组
→ Background 打开新标签页展示
```

#### 步骤 5：全量采集

```javascript
用户点击"继续采集全部"
→ Content Script 检测"下一页"按钮或滚动容器
→ 循环：
  1. 滚动/点击翻页
  2. 等待内容加载
  3. 提取数据
  4. 发送给展示页面更新
  5. 检测是否还有更多数据
  6. 询问用户是否继续
```

### 4.2 状态机

```
IDLE → CAPTURING → EDITING_HEADERS → PREVIEWING → EXTRACTING → COMPLETED
  ↓         ↓              ↓                ↓            ↓
PAUSED ──────────────────────────────────────────────────→
```

**状态说明**：
- **IDLE**: 空闲，等待用户操作
- **CAPTURING**: 正在捕获页面结构
- **EDITING_HEADERS**: 用户正在编辑表头
- **PREVIEWING**: 正在预览提取数据
- **EXTRACTING**: 正在全量采集
- **COMPLETED**: 采集完成
- **PAUSED**: 暂停状态

### 4.3 数据存储策略

| 数据类型 | 存储方式 | 生命周期 |
|---------|---------|---------|
| 用户配置（API Key 等） | chrome.storage.local | 永久 |
| 临时会话数据 | chrome.storage.session | 关闭浏览器清空 |
| 采集的数据 | IndexedDB（通过预览页） | 关闭标签页清空 |

---

## 五、关键算法与交互细节

### 5.1 CSS 选择器智能回退机制

当 AI 推荐的选择器提取失败时，自动尝试回退策略：

```javascript
const fallbackChains = {
  "价格": [
    ".price",                    // AI 首选
    "[class*='price']",          // 模糊匹配
    ".product-price",
    "[data-price]",
    "span:contains('¥')",        // 包含货币符号
    ".cost",
    ".amount"
  ],
  "商品名称": [
    ".title",
    "[class*='title']",
    "[class*='name']",
    "h2",
    "h3",
    "a.product-link"
  ],
  "图片链接": [
    "img@src",
    "img@data-src",
    "[class*='image'] img@src",
    "[class*='photo'] img@src"
  ]
};
```

**实现逻辑**：
```javascript
async function extractWithFallback(element, fieldName, fallbackChain) {
  for (const selector of fallbackChain) {
    const value = await extractBySelector(element, selector);
    if (value && value.trim() !== '') {
      return value;
    }
  }
  return null; // 所有选择器都失败
}
```

### 5.2 翻页检测与加载逻辑

#### 自动翻页模式

```javascript
async function autoPaginate() {
  let pageCount = 0;
  const maxPages = 10;

  while (pageCount < maxPages) {
    // 1. 尝试找"下一页"按钮
    const nextButton = findNextButton();
    if (nextButton) {
      nextButton.click();
      await waitForNewContent();
    }
    // 2. 尝试滚动加载
    else if (hasScrollLoad()) {
      await scrollToBottom();
      await waitForNewContent();
    }
    // 3. 没有更多数据
    else {
      break;
    }

    // 4. 提取当前页数据
    const newData = extractData();
    allData.push(...newData);

    // 5. 询问用户是否继续
    const shouldContinue = await askUser(
      `已加载 ${newData.length} 条数据，是否继续？`
    );
    if (!shouldContinue) break;

    pageCount++;
  }
}
```

#### "下一页"按钮识别规则

```javascript
function findNextButton() {
  const selectors = [
    'a:contains("下一页")',
    'a:contains("next")',
    'a:contains(">>")',
    'a:contains("›")',
    '[aria-label*="next"]',
    '[class*="next"]',
    '[class*="pagination"]'
  ];

  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (element) return element;
  }

  return null;
}
```

### 5.3 表格分页与展示

**表格特性**：
- 每页显示：50 条数据（可调整）
- 分页器样式：`[<] [1] [2] [3] ... [10] [>]`
- 实时数据量显示：`共 1,234 条数据，第 1/25 页`

**数据更新策略**：
- 新数据追加到现有数据集
- 使用虚拟滚动优化大表格性能
- 支持列排序（点击列头）
- 支持列宽调整

### 5.4 用户交互细节

#### 表头编辑器 UI

```html
<div class="header-editor">
  <h3>📋 AI 推荐的表头字段</h3>

  <div id="header-list">
    <div class="header-item">
      <input type="text" value="商品名称" />
      <button class="btn-delete">🗑️</button>
    </div>
    <div class="header-item">
      <input type="text" value="价格" />
      <button class="btn-delete">🗑️</button>
    </div>
    <!-- 更多表头... -->
  </div>

  <button id="btn-add-header">+ 添加新字段</button>
  <button id="btn-reset-headers">恢复 AI 推荐</button>
  <button id="btn-start-preview">开始预览 →</button>
</div>
```

#### 采集控制 UI

```html
<div class="extraction-control">
  <div class="alert">
    ⚠️  检测到还有更多数据
  </div>

  <div class="stats">
    已采集：<strong>156</strong> 条<br/>
    预估剩余：约 <strong>300</strong> 条
  </div>

  <div class="actions">
    <button id="btn-continue">继续采集</button>
    <button id="btn-stop">停止</button>
    <button id="btn-all">全部采集</button>
  </div>
</div>
```

---

## 六、错误处理与边界情况

### 6.1 常见错误场景

#### 场景 A：AI API 调用失败

**错误表现**：API 超时 / 配额用完 / 网络错误

**处理策略**：
```javascript
async function callAIAPI(prompt) {
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`
      },
      body: JSON.stringify({ prompt })
    });

    if (!response.ok) {
      throw new Error(`API 请求失败: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    // 显示友好的错误提示
    showError(`AI API 调用失败: ${error.message}`);

    // 提供解决建议
    showSuggestions([
      '检查 API Key 是否正确',
      '检查网络连接',
      '确认 API 配额是否充足',
      '尝试重试'
    ]);

    // 记录错误日志
    console.error('[AI API Error]', error);

    return null;
  }
}
```

#### 场景 B：无法识别页面结构

**错误表现**：AI 未找到列表 / 表格结构

**处理策略**：
```javascript
if (!pageStructure.lists || pageStructure.lists.length === 0) {
  showMessage('未检测到重复的数据结构', 'warning');

  // 提供"手动选择示例"功能
  showManualSelectMode(() => {
    // 用户点击页面上的一个示例元素
    const sampleElement = await getUserSelection();
    // AI 基于此分析
    return analyzeFromSample(sampleElement);
  });

  return;
}
```

#### 场景 C：提取数据为空

**错误表现**：预览提取 10 条，但结果为空

**处理策略**：
```javascript
if (previewData.length === 0) {
  showMessage('未能提取到数据', 'error');

  // 提供调试模式
  showDebugInfo({
    attemptedSelectors: allSelectors,
    pageStructure: pageStructure
  });

  // 允许用户手动输入 CSS 选择器
  showManualSelectorEditor();

  return;
}
```

#### 场景 D：翻页检测失败

**错误表现**：无法找到"下一页"按钮或触发滚动加载

**处理策略**：
```javascript
if (!canFindNextPageMethod()) {
  showMessage('自动翻页失败', 'warning');

  // 提供"手动翻页模式"
  showManualPaginationMode({
    onPaginationComplete: () => {
      extractData();
    }
  });

  return;
}
```

### 6.2 数据验证与清洗

```javascript
// 检查数据质量
function validateData(data) {
  const issues = [];

  data.forEach((row, index) => {
    // 检查必需字段
    if (!row.name || row.name.trim() === '') {
      issues.push(`第 ${index + 1} 行：缺少商品名称`);
    }

    // 检查 URL 格式
    if (row.link && !isValidUrl(row.link)) {
      issues.push(`第 ${index + 1} 行：链接格式错误`);
    }

    // 检查重复数据
    const duplicates = data.filter(d => d.name === row.name);
    if (duplicates.length > 1) {
      issues.push(`第 ${index + 1} 行：可能存在重复数据`);
    }
  });

  return issues;
}
```

**数据清洗选项**：
- 自动去除首尾空格
- 移除完全重复的行
- 统一日期格式
- 移除 HTML 标签

### 6.3 性能优化

| 数据量 | 处理策略 |
|-------|---------|
| < 1000 条 | 正常展示 |
| 1000-5000 条 | 启用虚拟滚动 |
| 5000-10000 条 | 强制分页，提示性能影响 |
| > 10000 条 | 限制采集，提示分批导出 |

**内存管理**：
- 使用 IndexedDB 存储大量数据
- 定期清理已删除的数据
- 关闭标签页时释放资源

---

## 七、测试策略

### 7.1 测试场景矩阵

| 场景类型 | 测试页面 | 验证要点 |
|---------|---------|---------|
| **电商列表** | 淘宝/京东商品页 | 表头推荐准确性、价格提取、翻页识别 |
| **新闻列表** | 新闻网站文章列表 | 标题、时间、作者提取、日期格式化 |
| **搜索结果** | Google/Bing 搜索 | 标题、链接、描述提取、无限滚动 |
| **表格数据** | 维基百科表格 | 表头识别、多列数据、复杂布局 |
| **懒加载页面** | 图片瀑布流 | 滚动触发、等待加载、数据追加 |
| **分页页面** | 各种翻页样式 | 不同"下一页"按钮识别 |
| **复杂布局** | 仪表盘页面 | 多个列表区域、数据区域识别 |

### 7.2 单元测试

关键函数需要单元测试：
- CSS 选择器提取函数
- 翻页检测函数
- 数据验证函数
- 回退机制函数

### 7.3 集成测试

完整流程测试：
1. 页面捕获 → AI 分析 → 表头推荐
2. 表头编辑 → 预览提取
3. 全量采集 → 数据导出

---

## 八、用户体验优化

### 8.1 提示与引导

**首次使用**：
- 显示功能引导教程（3-5 步）
- 高亮关键功能按钮
- 提供示例指令

**操作提示**：
- 每个步骤显示当前进度
- 错误时提供解决建议
- 成功时显示简短确认

### 8.2 快捷操作

键盘快捷键：
- `Ctrl/Cmd + Enter`：开始预览
- `Esc`：关闭当前操作
- `Ctrl/Cmd + S`：导出数据

### 8.3 视觉反馈

- 加载动画：显示 AI 正在思考 / 提取
- 进度条：实时更新采集进度
- 数据闪烁：新数据插入时高亮显示
- 错误高亮：空数据 / 异常数据标红

---

## 九、隐私与权限

### 9.1 申请的权限

```json
{
  "permissions": [
    "storage",
    "activeTab",
    "scripting"
  ],
  "host_permissions": [
    "https://open.bigmodel.cn/*"  // 智谱 AI API
  ]
}
```

### 9.2 隐私保护

- 不收集用户浏览历史
- API Key 本地加密存储（chrome.storage.local）
- 仅在用户主动使用时访问页面内容
- 不向第三方发送页面数据（仅发送结构摘要给 AI）
- 关闭浏览器自动清空临时数据

### 9.3 安全建议

- 提醒用户不要在公共电脑上保存 API Key
- 支持"使用后清除"功能
- 定期提醒检查 API 配额使用情况

---

## 十、部署与更新

### 10.1 打包与发布

**开发者版**：
```bash
# 打包为 .crx 文件
chrome.exe --pack-extension=path/to/extension

# 或直接加载未打包的扩展
chrome://extensions/ → 开发者模式 → 加载已解压的扩展程序
```

**正式版**：
- 发布到 Chrome Web Store
- 需要开发者账号（$5 一次性费用）
- 审核周期：1-3 个工作日

### 10.2 版本管理

采用语义化版本号：`主版本.次版本.修订号`

- **v1.0.0**：基础功能（MVP）
- **v1.1.0**：新增两步式工作流
- **v1.2.0**：支持翻页采集
- **v2.0.0**：截图标注功能

### 10.3 更新策略

- 使用 Chrome Extension 的自动更新机制
- 在 manifest.json 中配置 update URL
- 提供手动检查更新功能

---

## 十一、后续规划

### 11.1 短期规划（1-2 个月）

- [ ] 完成 MVP 版本开发
- [ ] 内部测试与 bug 修复
- [ ] 小范围用户测试
- [ ] 发布到 Chrome Web Store

### 11.2 中期规划（3-6 个月）

- [ ] 支持翻页采集（已完成设计）
- [ ] 数据去重功能
- [ ] 批量 URL 采集
- [ ] 定时任务（每日自动采集）

### 11.3 长期规划（6-12 个月）

- [ ] 截图标注交互
- [ ] 云端同步（跨设备）
- [ ] 数据可视化（图表展示）
- [ ] 支持更多 AI 模型（OpenAI、Claude 等）

---

## 十二、总结

本设计方案实现了以下核心目标：

✅ **两步式智能工作流**：AI 推荐表头 → 用户编辑 → 预览提取 → 全量采集

✅ **完全用户控制**：表头可编辑、采集可暂停、智能询问是否继续

✅ **智能加载机制**：支持滚动加载和翻页加载

✅ **新标签页展示**：表格 + 分页 + 实时更新 + 按需导出

✅ **简化技术栈**：HTML + CSS + JavaScript + 智谱 API，无需构建工具

✅ **零代码门槛**：用自然语言描述需求，AI 自动完成提取

**核心优势**：
- 智能理解（AI 分析页面结构）
- 用户可控（每步都可干预）
- 性能优化（大表格虚拟滚动）
- 隐私安全（本地处理，不保留记录）

---

*文档版本：v1.1.0*
*最后更新：2026-01-27*
