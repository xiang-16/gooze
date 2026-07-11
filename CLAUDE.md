# CLAUDE.md

本文档为 Claude Code (claude.ai/code) 提供在此代码库中工作的指导。

## 项目概述

这是一个使用 Electron 构建的桌面宠物应用，包含一只在屏幕上漫游的动画大鹅。应用简约，具有透明的置顶窗口和智能鼠标事件处理。

## 命令

### 开发
- 安装依赖：`npm install`
- 启动应用：`npm start`
- 调试模式：取消注释 [main.js](main.js#L108) 中的 `mainWindow.webContents.openDevTools()`

### 构建与分发
目前未配置构建脚本。如需打包分发，可考虑添加：
- `npm run build`：使用 electron-builder 或 electron-forge 打包
- `npm run dist`：创建可分发包

## 架构

### 文件结构
- **[main.js](main.js)**：Electron 主进程（主要入口点）
  - 配置透明、无边框、置顶窗口（全屏）
  - 处理鼠标事件穿透的 IPC（`set-ignore-mouse-events`）
  - 实现右键上下文菜单，包含暂停/恢复和退出选项
  - 设置窗口覆盖整个屏幕工作区（0,0 位置）
- **[index.html](index.html)**：渲染进程 UI
  - 包含用于大鹅渲染的全屏画布
  - 包含显示当前状态和位置的调试覆盖层
  - 透明背景和光标处理的最小 CSS
  - 大鹅叫声音频占位元素
- **[goose.js](goose.js)**：核心动画和逻辑（已精简）
  - 基于精灵表的动画系统
  - 行为状态的有限状态机
  - 鼠标事件处理（点击穿透、拖拽、右键菜单）
  - 基于画布的像素级精灵显示

### 核心概念

#### 状态管理
大鹅作为有限状态机运行，状态定义在 `GooseState` 枚举中（[goose.js:154-160](goose.js#L154-L160)）：
- `WANDERING`：随机移动，带有行走动画和边界检测
- `IDLE`：静止，带有张望/坐姿动画（已移除头部旋转/眨眼遗留代码）
- `CHASING`：以正常行走速度跟随鼠标光标（每帧 0.03% 概率）
- `HARASSING`：飞到鼠标前方 30px 位置（每帧 0.05% 概率）
- `CLICKED`：已定义但未用于动画（点击显示“嘎！”文字覆盖）

附加标志：
- `isDragging`：为 true 时表示大鹅正在被拖拽（使用飞行动画）

状态在 `updateState()`（[goose.js:599-627](goose.js#L599-L627)）中管理，委托给特定状态的更新函数。

#### 精灵表动画系统
- **SpriteSheet 类**（[goose.js:18-67](goose.js#L18-L67)）：加载和管理 `./assets/goose.png`（480×544，每帧 32×32）
- **动画映射**（[goose.js:80-98](goose.js#L80-L98)）：10 个动画行，用于左右变体（已移除未使用的动画行）
- **帧数配置**（[goose.js:101-119](goose.js#L101-L119)）：每个动画有定义的帧数（4-10 帧）
- **速度配置**（[goose.js:122-140](goose.js#L122-L140)）：`ANIMATION_SPEEDS` 设置帧延迟（1/速度 = 延迟帧数）
  - 行走：0.01665（60 帧延迟）
  - 张望/坐姿：0.01（100 帧延迟）
  - 跳跃：0.025（40 帧延迟）
  - 飞行：0.0333（30 帧延迟）
- **动画选择**：`getAnimationForState()`（[goose.js:227-254](goose.js#L227-L254)）将状态映射到精灵表行
- **帧推进**：`updateAnimation()`（[goose.js:259-305](goose.js#L259-L305)）使用 `frameTimer` 和 `frameSpeed`

#### 鼠标事件处理
- **透明区域**：鼠标事件穿透到底层应用
- **大鹅区域**：鼠标事件被捕获用于交互
- **拖拽**：点击并拖拽移动大鹅，视觉上提升 10px
- **右键**：上下文菜单，包含暂停/恢复和退出选项
- **点击**：显示“嘎！”文字 60 帧（不中断状态）

通过 IPC 实现：`goose.js` 向 `main.js` 发送事件以控制鼠标穿透。

#### 视觉表现
- 使用精灵表绘制大鹅（`drawGoose()` [goose.js:336-406](goose.js#L336-L406)）
- 禁用图像平滑以实现像素级清晰度
- 独立的左右动画（无水平翻转）
- 点击时在大鹅上方绘制“嘎！”文字
- 画布随窗口调整大小（`updateCanvasSize()` [goose.js:308-329](goose.js#L308-L329)）

## 开发模式

### 添加新状态
1. 在 [goose.js:154-160](goose.js#L154-L160) 的 `GooseState` 枚举中添加状态
2. 按照 [goose.js:416-597](goose.js#L416-L597) 中的模式创建 `updateNewState()` 函数
3. 在 [goose.js:611-626](goose.js#L611-L626) 的 `updateState()` switch 语句中添加 case
4. 更新 `getAnimationForState()` [goose.js:227-254](goose.js#L227-L254) 以返回适当的动画行
5. 考虑状态转换（何时进入/退出）

### 修改视觉外观
- 更新精灵表 PNG（`./assets/goose.png`）
- 如果精灵表布局更改，调整 `ANIMATION_ROWS` 映射 [goose.js:80-98](goose.js#L80-L98)
- 修改 `ANIMATION_FRAMES` [goose.js:101-119](goose.js#L101-L119) 以更改帧数
- 调整 `ANIMATION_SPEEDS` [goose.js:122-140](goose.js#L122-L140) 以更改动画时序

### IPC 通信
- **`set-ignore-mouse-events`**（[main.js:75-77](main.js#L75-L77), [goose.js:728-730](goose.js#L728-L730), [goose.js:815-817](goose.js#L815-L817)）
  - 渲染器 → 主进程：根据光标位置控制鼠标穿透
  - `true`：事件穿透，`false`：事件捕获
- **`show-context-menu`**（[main.js:80-105](main.js#L80-L105), [goose.js:892-895](goose.js#L892-L895)）
  - 渲染器 → 主进程：请求显示右键菜单
  - 传递 `isAnimating` 状态用于菜单标签
- **`toggle-animation`**（[main.js:91](main.js#L91), [goose.js:902-911](goose.js#L902-L911)）
  - 主进程 → 渲染器：暂停/恢复动画循环
  - `true`：暂停，`false`：恢复
- **`set-speed-multiplier`** 和 **`speed-multiplier-changed`**：用于速度调节

## 关键实现细节

### 窗口配置（[main.js:54-69](main.js#L54-L69)）
- `transparent: true`, `frame: false`, `alwaysOnTop: true`
- `skipTaskbar: true` 从任务栏/程序坞隐藏
- `resizable: false` 保持全屏尺寸
- `nodeIntegration: true` 和 `contextIsolation: false` 用于简化 IPC
- 窗口定位在 (0,0) 覆盖整个屏幕工作区

### 坐标系（全屏模式）
- 大鹅在全屏内移动：0 到 (screenWidth - GOOSE_SIZE)
- `GOOSE_SIZE`：96px（32×3 缩放）（[goose.js:203](goose.js#L203)）
- 画布动态调整大小（`updateCanvasSize()` [goose.js:308-329](goose.js#L308-L329)）
- 屏幕边界触发随机方向改变

### 动画状态机
- **当前动画**：`goose.currentAnimation`（ANIMATION_ROWS 常量）
- **当前帧**：`goose.currentFrame`（基于 0 的索引）
- **帧计时器**：`goose.frameTimer` 每帧累积 `frameSpeed`
- **方向**：`goose.flipX`（1=右，-1=左）由移动方向设置
- **动画流程**：`animate()` → `updateState()` → `updateAnimation()` → `drawGoose()`

### 事件监听器（[goose.js:673-912](goose.js#L673-L912)）
- `click`：显示“嘎！”文字，播放叫声，中断 HARASSING
- `mousedown`：开始拖拽，禁用鼠标穿透
- `mousemove`：更新拖拽位置或鼠标位置用于 CHASING/HARASSING
- `mouseup`：结束拖拽，恢复鼠标穿透
- `contextmenu`：在大鹅区域显示右键菜单
- `resize`：更新画布大小
- `mousemove`（全局）：更新鼠标位置和鼠标穿透状态

## 函数参考（goose.js）

### 状态管理
- `getAnimationForState()` ([227](goose.js#L227))：将状态+方向映射到精灵表行
- `updateWandering()` ([416](goose.js#L416))：随机移动，状态转换
- `updateIdle()` ([471](goose.js#L471))：计时器返回漫游状态
- `updateChasing()` ([505](goose.js#L505))：以 `goose.speed` 向鼠标移动
- `updateHarassing()` ([542](goose.js#L542))：飞到鼠标前方 30px 位置
- `updateState()` ([599](goose.js#L599))：主状态机切换

### 动画系统
- `updateAnimation()` ([259](goose.js#L259))：基于 `frameSpeed` 推进帧
- `drawGoose()` ([336](goose.js#L336))：渲染当前精灵帧 + “嘎！”文字

### 初始化与控制
- `updateCanvasSize()` ([308](goose.js#L308))：调整画布大小以匹配窗口
- `initGoose()` ([819](goose.js#L819))：随机位置/方向，重置计时器
- `startApp()` ([849](goose.js#L849))：设置画布、事件监听器、动画循环
- `animate()` ([634](goose.js#L634))：主动画循环（调用 `updateState()`, `drawGoose()`）

### 实用函数
- `isPointInGoose(x, y)` ([791](goose.js#L791))：检查点是否在大鹅边界内
- `updateMouseIgnore(mouseX, mouseY)` ([804](goose.js#L804))：发送 IPC 控制鼠标穿透

## 快速参考

### 状态转换
- **WANDERING → IDLE**：每帧 0.1% 概率
- **WANDERING → CHASING**：每帧 0.03% 概率  
- **WANDERING → HARASSING**：每帧 0.05% 概率
- **IDLE → WANDERING**：180 帧后（3 秒）
- **CHASING → IDLE**：当距离鼠标小于 5px 时
- **HARASSING → WANDERING**：300 帧后或被点击时

### 动画行（ANIMATION_ROWS）
- 2-3: 跳跃左/右（6 帧）
- 5-6: 行走左/右（4 帧）
- 7-8: 张望左/右（4 帧）
- 9-10: 坐姿左/右（4 帧）
- 11-12: 飞行左/右（10 帧）

### 关键常量
- `GOOSE_SIZE`：96（[goose.js:203](goose.js#L203)）
- `goose.speed`：0.5 像素/帧（[goose.js:167](goose.js#L167)）
- `ANIMATION_SPEEDS`：帧延迟配置（[goose.js:122-140](goose.js#L122-L140)）
- `SPRITE_CONFIG`：480×544，32×32 帧，15×17 网格（[goose.js:70-77](goose.js#L70-L77)）