// Goose Desktop Pet - 大鹅桌宠核心逻辑
// 使用 Canvas 绘制，requestAnimationFrame 驱动动画

// ==================== 全局变量和配置 ====================
const canvas = document.getElementById('goose-canvas');
const ctx = canvas.getContext('2d');
const debugState = document.getElementById('state-label');
const debugPos = document.getElementById('pos-label');

// Electron IPC 通信
const { ipcRenderer } = window.require ? window.require('electron') : require('electron');

// ==================== 精灵表类 ====================

/**
 * 精灵表类，负责加载和管理精灵表动画
 */
class SpriteSheet {
    constructor(imagePath, frameWidth, frameHeight, columns, rows) {
        this.image = new Image();
        this.image.src = imagePath;
        this.frameWidth = frameWidth;
        this.frameHeight = frameHeight;
        this.columns = columns;
        this.rows = rows;
        this.totalFrames = columns * rows;
        this.loaded = false;

        this.image.onload = () => {
            this.loaded = true;
            console.log('Sprite sheet loaded:', imagePath);
        };

        this.image.onerror = () => {
            console.error('Failed to load sprite sheet:', imagePath);
        };
    }

    /**
     * 获取指定行和列的帧坐标
     * @param {number} row - 行索引（0-based）
     * @param {number} col - 列索引（0-based）
     * @returns {Object} { sx, sy } 源坐标
     */
    getFrame(row, col) {
        if (!this.loaded) return { sx: 0, sy: 0 };

        const sx = col * this.frameWidth;
        const sy = row * this.frameHeight;
        return { sx, sy };
    }

    /**
     * 获取动画序列的帧
     * @param {number} row - 动画行
     * @param {number} frameIndex - 帧索引（0-based）
     * @param {number} frameCount - 总帧数
     * @returns {Object} { sx, sy } 源坐标
     */
    getAnimationFrame(row, frameIndex, frameCount) {
        if (!this.loaded) return { sx: 0, sy: 0 };

        // 确保帧索引在范围内
        const col = frameIndex % frameCount;
        return this.getFrame(row, col);
    }
}

// 精灵表配置
const SPRITE_CONFIG = {
    imagePath: './assets/goose.png',
    frameWidth: 32,
    frameHeight: 32,
    columns: 15,
    rows: 17,
    totalFrames: 108
};

// 动画行配置（对应精灵表的行）
const ANIMATION_ROWS = {
    JUMP_LEFT: 2,        // 跳跃左 (6帧)
    JUMP_RIGHT: 3,       // 跳跃右 (6帧)
    WALK_LEFT: 5,        // 行走左 (4帧)
    WALK_RIGHT: 6,       // 行走右 (4帧)
    LOOK_LEFT: 7,        // 张望/坐姿左 (4帧)
    LOOK_RIGHT: 8,       // 张望/坐姿右 (4帧)
    SIT_LEFT: 9,         // 坐姿左 (4帧)
    SIT_RIGHT: 10,       // 坐姿右 (4帧)
    FLY_LEFT: 11,        // 飞行左 (10帧)
    FLY_RIGHT: 12,       // 飞行右 (10帧)
    TURN: 13             // 转身动画 (假设4帧)
};

// 动画帧数配置
const ANIMATION_FRAMES = {
    [ANIMATION_ROWS.JUMP_LEFT]: 6,
    [ANIMATION_ROWS.JUMP_RIGHT]: 6,
    [ANIMATION_ROWS.WALK_LEFT]: 4,
    [ANIMATION_ROWS.WALK_RIGHT]: 4,
    [ANIMATION_ROWS.LOOK_LEFT]: 4,
    [ANIMATION_ROWS.LOOK_RIGHT]: 4,
    [ANIMATION_ROWS.SIT_LEFT]: 4,
    [ANIMATION_ROWS.SIT_RIGHT]: 4,
    [ANIMATION_ROWS.FLY_LEFT]: 10,
    [ANIMATION_ROWS.FLY_RIGHT]: 10,
    [ANIMATION_ROWS.TURN]: 4
};

// 动画播放速度配置（每帧递增值，越小播放越慢）
const ANIMATION_SPEEDS = {
    [ANIMATION_ROWS.JUMP_LEFT]: 0.0375,         // 跳跃：延迟26.7帧（加速1.5倍）
    [ANIMATION_ROWS.JUMP_RIGHT]: 0.0375,
    [ANIMATION_ROWS.WALK_LEFT]: 0.025,          // 行走：延迟40帧（加速1.5倍）
    [ANIMATION_ROWS.WALK_RIGHT]: 0.025,
    [ANIMATION_ROWS.LOOK_LEFT]: 0.015,          // 张望：延迟66.7帧（加速1.5倍）
    [ANIMATION_ROWS.LOOK_RIGHT]: 0.015,
    [ANIMATION_ROWS.SIT_LEFT]: 0.015,           // 坐姿：延迟66.7帧（加速1.5倍）
    [ANIMATION_ROWS.SIT_RIGHT]: 0.015,
    [ANIMATION_ROWS.FLY_LEFT]: 0.05,            // 飞行：延迟20帧（加速1.5倍）
    [ANIMATION_ROWS.FLY_RIGHT]: 0.05,
    [ANIMATION_ROWS.TURN]: 0.0375               // 转身：延迟26.7帧（加速1.5倍）
};

// 创建精灵表实例
const spriteSheet = new SpriteSheet(
    SPRITE_CONFIG.imagePath,
    SPRITE_CONFIG.frameWidth,
    SPRITE_CONFIG.frameHeight,
    SPRITE_CONFIG.columns,
    SPRITE_CONFIG.rows
);

// ==================== 大鹅状态枚举 ====================

// 大鹅状态枚举
const GooseState = {
    WANDERING: 'wandering',   // 游走状态
    IDLE: 'idle',              // 待机状态
    CHASING: 'chasing',        // 追光标状态
    CLICKED: 'clicked',        // 被点击状态
    HARASSING: 'harassing'     // 骚扰模式
};

// 大鹅属性
let goose = {
    x: 0,           // 在容器中的 x 坐标（0-100）
    y: 0,           // 在容器中的 y 坐标（0-100）
    direction: 0,   // 运动方向（弧度，0 向右，π/2 向下，π 向左，3π/2 向上）
    get speed() {
        const calculatedSpeed = BASE_SPEED * speedMultiplier;
        // 调试：每100帧输出一次速度（避免太多日志）
        if (Math.random() < 0.001) {
            console.log(`goose.speed getter: BASE_SPEED=${BASE_SPEED}, multiplier=${speedMultiplier}, speed=${calculatedSpeed}`);
        }
        return calculatedSpeed;
    }, // 移动速度（像素/帧）
    state: GooseState.WANDERING,  // 当前状态
    flipX: 1,       // 水平翻转（1 正常，-1 翻转）

    // 动画计时器
    idleTimer: 0,   // 待机计时器（帧数）
    idleAnimationType: ANIMATION_ROWS.LOOK_RIGHT, // 当前待机动画类型
    idleDuration: 0, // 待机总持续时间（帧数）
    walkCycle: 0,   // 行走循环（用于脚摆动）
    clickedTimer: 0, // 点击动画计时器
    harassingTimer: 0, // 骚扰模式计时器

    // 精灵动画属性
    currentAnimation: ANIMATION_ROWS.WALK_RIGHT, // 当前动画行
    currentFrame: 0,      // 当前帧索引
    frameTimer: 0,        // 帧计时器
    frameSpeed: 0.01665,   // 动画播放速度（每帧递增值，越大播放越快）默认行走速度
    animationComplete: false, // 动画是否播放完成（用于一次性动画）

    // 渲染偏移（用于抖动、拖拽等效果）
    renderOffsetX: 0,
    renderOffsetY: 0,


};

// 速度控制
const BASE_SPEED = 0.35; // 基础移动速度（像素/帧）
let speedMultiplier = 1.0; // 速度倍数，默认1.0
console.log(`Initial speed multiplier: ${speedMultiplier}`);

// 屏幕尺寸（动态更新）
let screenWidth = window.innerWidth;
let screenHeight = window.innerHeight;
const GOOSE_SIZE = 96; // 大鹅尺寸（32x3 = 96）

// 鼠标位置
let mousePos = { x: screenWidth / 2, y: screenHeight / 2 };

// 拖拽状态
let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;

// 动画控制
let isAnimating = true;
let animationRequestId = null;

// "嘎！"文字显示控制
let gaText = {
    visible: false,
    timer: 0
};

/**
 * 根据状态和方向获取动画行
 * @returns {number} 动画行索引
 */
function getAnimationForState() {
    const state = goose.state;
    const isMovingRight = goose.flipX === 1;

    switch (state) {
        case GooseState.WANDERING:
            return isMovingRight ? ANIMATION_ROWS.WALK_RIGHT : ANIMATION_ROWS.WALK_LEFT;

        case GooseState.IDLE:
            return goose.idleAnimationType;

        case GooseState.CHASING:
            // 追光标使用行走动画，但速度可能不同
            return isMovingRight ? ANIMATION_ROWS.WALK_RIGHT : ANIMATION_ROWS.WALK_LEFT;

        case GooseState.HARASSING:
            // 骚扰模式使用飞行动画
            const anim = isMovingRight ? ANIMATION_ROWS.FLY_RIGHT : ANIMATION_ROWS.FLY_LEFT;
            console.log(`getAnimationForState HARASSING: isMovingRight=${isMovingRight}, anim=${anim}, flipX=${goose.flipX}`);
            return anim;

        // 点击状态已被移除，显示"嘎！"文字而不是跳跃动画
        // 拖拽状态可以使用起飞动画（飞行前几帧）

        default:
            return isMovingRight ? ANIMATION_ROWS.WALK_RIGHT : ANIMATION_ROWS.WALK_LEFT;
    }
}

/**
 * 更新动画帧
 */
function updateAnimation() {
    // 根据状态决定动画行
    const targetAnimation = getAnimationForState();

    // 如果动画行改变，重置动画
    if (goose.currentAnimation !== targetAnimation) {
        goose.currentAnimation = targetAnimation;
        goose.currentFrame = 0;
        goose.frameTimer = 0;
        goose.animationComplete = false;
        // 更新动画速度（从配置中获取）
        goose.frameSpeed = (ANIMATION_SPEEDS[goose.currentAnimation] || 0.01665) * speedMultiplier;
    }

    // 如果正在拖拽，使用飞行动画（前几帧模拟起飞）
    if (isDragging) {
        goose.currentAnimation = goose.flipX === 1 ? ANIMATION_ROWS.FLY_RIGHT : ANIMATION_ROWS.FLY_LEFT;
        goose.currentFrame = 0; // 使用第一帧
        goose.frameTimer = 0;
        goose.animationComplete = false;
        goose.frameSpeed = (ANIMATION_SPEEDS[goose.currentAnimation] || 0.01665) * speedMultiplier;
        return;
    }

    // 如果没有动画或已完成，跳过
    if (goose.animationComplete) return;

    // 获取当前动画的总帧数
    const totalFrames = ANIMATION_FRAMES[goose.currentAnimation] || 1;

    // 检查是否是飞行动画
    const isFlyAnimation = goose.currentAnimation === ANIMATION_ROWS.FLY_LEFT ||
                          goose.currentAnimation === ANIMATION_ROWS.FLY_RIGHT;

    // 飞行动画的扇翅膀帧范围（假设10帧中，帧2-7是扇翅膀，共6帧）
    const FLY_LOOP_START_FRAME = 2;
    const FLY_LOOP_END_FRAME = 7; // 包含

    // 更新帧计时器（使用当前动画的速度）
    goose.frameTimer += goose.frameSpeed;

    // 如果计时器超过1，切换到下一帧
    if (goose.frameTimer >= 1) {
        // 计算下一帧
        let nextFrame = goose.currentFrame + 1;

        // 检查是否是坐姿动画（SIT_LEFT或SIT_RIGHT）
        const isSitAnimation = goose.currentAnimation === ANIMATION_ROWS.SIT_LEFT ||
                              goose.currentAnimation === ANIMATION_ROWS.SIT_RIGHT;

        // 特殊处理飞行动画循环
        if (isFlyAnimation) {
            // 确保当前帧在循环范围内
            if (goose.currentFrame < FLY_LOOP_START_FRAME) {
                nextFrame = FLY_LOOP_START_FRAME;
            } else if (nextFrame > FLY_LOOP_END_FRAME) {
                // 超过循环结束帧，回到起始帧
                nextFrame = FLY_LOOP_START_FRAME;
            }
            goose.currentFrame = nextFrame;
        } else if (nextFrame >= totalFrames) {
            // 到达最后一帧
            if (isSitAnimation) {
                // 坐姿动画：保持在最后一帧，标记动画完成
                goose.currentFrame = totalFrames - 1; // 保持在最后一帧
                goose.animationComplete = true;
            } else if (goose.currentAnimation === ANIMATION_ROWS.TURN) {
                // 转身动画：播放一次后回到站立/行走
                goose.currentFrame = 0;
                goose.animationComplete = true;
                // 转身完成后根据方向切换到行走动画，并更新速度
                goose.currentAnimation = goose.flipX === 1 ? ANIMATION_ROWS.WALK_RIGHT : ANIMATION_ROWS.WALK_LEFT;
                goose.frameSpeed = (ANIMATION_SPEEDS[goose.currentAnimation] || 0.01665) * speedMultiplier;
            } else {
                // 其他动画：循环播放
                goose.currentFrame = 0;
            }
        } else {
            // 还有下一帧，继续播放
            goose.currentFrame = nextFrame;
        }

        goose.frameTimer = 0;
    }
}

/**
 * 更新 Canvas 尺寸和屏幕尺寸
 */
function updateCanvasSize() {
    screenWidth = window.innerWidth;
    screenHeight = window.innerHeight;

    // 设置 Canvas 的 width 和 height 属性（像素尺寸）
    canvas.width = screenWidth;
    canvas.height = screenHeight;

    // 设置 CSS 尺寸（确保 Canvas 覆盖容器）
    canvas.style.width = '100%';
    canvas.style.height = '100%';

    // 确保大鹅在新边界内
    if (goose.x > screenWidth - GOOSE_SIZE) {
        goose.x = Math.max(0, screenWidth - GOOSE_SIZE);
    }
    if (goose.y > screenHeight - GOOSE_SIZE) {
        goose.y = Math.max(0, screenHeight - GOOSE_SIZE);
    }

    console.log(`Canvas size updated: ${screenWidth}x${screenHeight}`);
}

// ==================== 绘图函数 ====================

/**
 * 绘制大鹅
 */
function drawGoose() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 更新动画帧
    updateAnimation();

    // 如果精灵表未加载，显示占位矩形
    if (!spriteSheet.loaded) {
        ctx.fillStyle = '#ff9900';
        ctx.fillRect(goose.x, goose.y, GOOSE_SIZE, GOOSE_SIZE);
        ctx.strokeStyle = '#000000';
        ctx.strokeRect(goose.x, goose.y, GOOSE_SIZE, GOOSE_SIZE);
        ctx.fillStyle = '#000000';
        ctx.fillText('Loading...', goose.x + 10, goose.y + 50);
        return;
    }

    ctx.save();

    // 禁用图像平滑，保持像素清晰
    ctx.imageSmoothingEnabled = false;
    ctx.msImageSmoothingEnabled = false;
    ctx.mozImageSmoothingEnabled = false;
    ctx.webkitImageSmoothingEnabled = false;
    ctx.oImageSmoothingEnabled = false;

    // 注意：我们不再使用水平翻转，因为精灵表已有独立的左右动画
    const drawX = goose.x + goose.renderOffsetX;
    const drawY = goose.y + goose.renderOffsetY;

    // 获取当前动画帧
    const totalFrames = ANIMATION_FRAMES[goose.currentAnimation] || 1;
    const frame = spriteSheet.getAnimationFrame(goose.currentAnimation, goose.currentFrame, totalFrames);

    // 绘制精灵帧（缩放为GOOSE_SIZE大小）
    ctx.drawImage(
        spriteSheet.image,
        frame.sx, frame.sy,                      // 源坐标
        SPRITE_CONFIG.frameWidth, SPRITE_CONFIG.frameHeight, // 源尺寸
        drawX, drawY,                            // 目标坐标
        GOOSE_SIZE, GOOSE_SIZE                   // 目标尺寸（缩放）
    );

    ctx.restore();

    // 绘制"嘎！"文字（如果可见）
    if (gaText.visible) {
        ctx.save();
        // 恢复水平翻转（文字不需要翻转）
        ctx.setTransform(1, 0, 0, 1, 0, 0);

        ctx.font = 'bold 24px Arial, sans-serif';
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';

        // 文字显示在大鹅头顶上方
        const textX = goose.x + GOOSE_SIZE / 2;
        const textY = goose.y - 10;

        // 可选：添加文字背景
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        const textWidth = ctx.measureText('嘎！').width;
        ctx.fillRect(textX - textWidth/2 - 5, textY - 24 - 5, textWidth + 10, 30);

        ctx.fillStyle = '#000000';
        ctx.fillText('嘎！', textX, textY);

        ctx.restore();
    }
}

/**
 * 绘制脚（带摆动动画）
 */
// ==================== 状态机函数 ====================

/**
 * 游走状态更新
 */
function updateWandering() {
    // 更新位置
    goose.x += Math.cos(goose.direction) * goose.speed;
    goose.y += Math.sin(goose.direction) * goose.speed;

    // 更新行走循环
    goose.walkCycle += 0.3;

    // 检查边界碰撞
    if (goose.x < 0 || goose.x > screenWidth - GOOSE_SIZE || goose.y < 0 || goose.y > screenHeight - GOOSE_SIZE) {
        // 碰到边界，随机选择新方向
        goose.direction = Math.random() * Math.PI * 2;

        // 确保大鹅不会卡在边界外
        goose.x = Math.max(0, Math.min(screenWidth - GOOSE_SIZE, goose.x));
        goose.y = Math.max(0, Math.min(screenHeight - GOOSE_SIZE, goose.y));
    }

    // 保存旧的翻转状态
    const oldFlipX = goose.flipX;

    // 根据方向设置水平翻转（左/右，严格判断）
    goose.flipX = Math.cos(goose.direction) > 0 ? 1 : -1;

    // 如果翻转状态改变，且当前不是转身动画，开始播放转身动画
    if (oldFlipX !== goose.flipX && goose.currentAnimation !== ANIMATION_ROWS.TURN) {
        goose.currentAnimation = ANIMATION_ROWS.TURN;
        goose.currentFrame = 0;
        goose.frameTimer = 0;
        goose.animationComplete = false;
        goose.frameSpeed = (ANIMATION_SPEEDS[ANIMATION_ROWS.TURN] || 0.025) * speedMultiplier;
    }

    // 随机切换到待机状态（每帧 0.1% 几率）
    if (Math.random() < 0.001) {
        goose.state = GooseState.IDLE;
        goose.idleTimer = 0;
    }

    // 随机触发追光标状态（每帧 0.03% 几率）
    if (Math.random() < 0.0003) {
        goose.state = GooseState.CHASING;
    }

    // 随机触发骚扰状态（每帧 0.05% 几率）
    if (Math.random() < 0.0005) {
        goose.state = GooseState.HARASSING;
        goose.harassingTimer = 0; // 初始化骚扰计时器
        console.log('HARASSING mode activated!');
    }
}

/**
 * 待机状态更新
 */
function updateIdle() {
    // 如果未初始化，随机选择待机动画和持续时间
    if (goose.idleDuration === 0) {
        // 三个待机动作：张望(LOOK)、坐姿(SIT)、跳跃(JUMP)
        const leftAnimations = [
            ANIMATION_ROWS.LOOK_LEFT,
            ANIMATION_ROWS.SIT_LEFT,
            ANIMATION_ROWS.JUMP_LEFT
        ];
        const rightAnimations = [
            ANIMATION_ROWS.LOOK_RIGHT,
            ANIMATION_ROWS.SIT_RIGHT,
            ANIMATION_ROWS.JUMP_RIGHT
        ];
        // 根据当前方向选择左右动画组
        const animationPool = goose.flipX === 1 ? rightAnimations : leftAnimations;
        // 随机选择一个动画
        const randomIndex = Math.floor(Math.random() * animationPool.length);
        goose.idleAnimationType = animationPool[randomIndex];

        // 随机持续时间：4到7秒（240fps下960-1680帧）
        goose.idleDuration = 960 + Math.floor(Math.random() * (1680 - 960 + 1));

        // 重置计时器
        goose.idleTimer = 0;

        console.log(`IDLE mode started: animation=${goose.idleAnimationType}, duration=${goose.idleDuration} frames`);
    }

    // 增加待机计时器
    goose.idleTimer++;

    // 检查是否达到持续时间
    if (goose.idleTimer >= goose.idleDuration) {
        goose.state = GooseState.WANDERING;
        // 重置待机参数
        goose.idleTimer = 0;
        goose.idleDuration = 0;
        // 重置动画完成标志（特别是坐姿动画）
        goose.animationComplete = false;
        // 随机选择新方向
        goose.direction = Math.random() * Math.PI * 2;
        console.log('IDLE mode ended');
        return;
    }
}

/**
 * 追光标状态更新
 */
function updateChasing() {
    // 计算到鼠标的距离和方向
    const dx = mousePos.x - goose.x;
    const dy = mousePos.y - goose.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // 如果距离小于5px，追到鼠标，切回IDLE状态
    if (distance < 5) {
        goose.state = GooseState.IDLE;
        goose.idleTimer = 0;
        return;
    }

    // 向鼠标位置移动，速度与普通游走相同
    const speed = goose.speed;
    const direction = Math.atan2(dy, dx);

    goose.direction = direction;
    goose.x += Math.cos(direction) * speed;
    goose.y += Math.sin(direction) * speed;

    // 更新行走循环
    goose.walkCycle += 0.3;

    // 检查边界（防止跑出屏幕）
    goose.x = Math.max(0, Math.min(screenWidth - GOOSE_SIZE, goose.x));
    goose.y = Math.max(0, Math.min(screenHeight - GOOSE_SIZE, goose.y));

    // 根据鼠标相对于大鹅的位置设置水平翻转（使用dx符号更可靠）
    goose.flipX = dx > 0 ? 1 : -1;
}


/**
 * 骚扰状态更新
 */
function updateHarassing() {
    // 增加计时器
    goose.harassingTimer++;


    // 计算到鼠标的距离和方向
    const dx = mousePos.x - goose.x;
    const dy = mousePos.y - goose.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // 如果距离小于等于5px，追到鼠标，结束骚扰模式
    if (distance <= 5) {
        goose.state = GooseState.WANDERING;
        console.log('HARASSING mode ended: reached mouse');
        return;
    }
    const direction = Math.atan2(dy, dx);

    // 目标位置：鼠标前方5px处（沿鼠标方向）
    const targetDistance = 5;
    const targetX = mousePos.x - Math.cos(direction) * targetDistance;
    const targetY = mousePos.y - Math.sin(direction) * targetDistance;

    // 向目标位置移动（速度比普通游走稍快）
    const speed = goose.speed * 2;
    const targetDx = targetX - goose.x;
    const targetDy = targetY - goose.y;
    const targetDistanceToGoose = Math.sqrt(targetDx * targetDx + targetDy * targetDy);

    if (targetDistanceToGoose > 2) {
        // 如果距离目标较远，向目标移动
        const moveDirection = Math.atan2(targetDy, targetDx);
        goose.x += Math.cos(moveDirection) * speed;
        goose.y += Math.sin(moveDirection) * speed;
        // 大鹅面向鼠标（骚扰对象）
        goose.direction = direction;
    } else {
        // 如果已经很接近目标，保持位置随鼠标漂移
        goose.x = targetX;
        goose.y = targetY;
        // 大鹅面向鼠标
        goose.direction = direction;
    }

    // 检查边界（防止跑出屏幕）
    goose.x = Math.max(0, Math.min(screenWidth - GOOSE_SIZE, goose.x));
    goose.y = Math.max(0, Math.min(screenHeight - GOOSE_SIZE, goose.y));

    // 根据鼠标相对于大鹅的位置设置水平翻转（dx < 0 时向右，尝试修正方向）
    goose.flipX = dx < 0 ? 1 : -1;
    console.log(`HARASSING: dx=${dx.toFixed(1)}, flipX=${goose.flipX}, direction=${goose.direction.toFixed(3)}`);

    // 更新行走循环
    goose.walkCycle += 0.3;
}

/**
 * 状态机主更新函数
 */
function updateState() {
    // 更新"嘎！"文字计时器
    if (gaText.visible && gaText.timer > 0) {
        gaText.timer--;
        if (gaText.timer <= 0) {
            gaText.visible = false;
        }
    }

    // 如果正在拖拽，跳过状态更新（但保持脚部动画）
    if (isDragging) {
        goose.walkCycle += 0.3;
        return;
    }

    switch (goose.state) {
        case GooseState.WANDERING:
            updateWandering();
            break;
        case GooseState.IDLE:
            updateIdle();
            break;
        case GooseState.CHASING:
            updateChasing();
            break;
        case GooseState.HARASSING:
            updateHarassing();
            break;
        default:
            console.warn('Unknown state:', goose.state);
    }
}

// ==================== 动画循环 ====================

/**
 * 主动画循环
 */
function animate() {
    // 如果动画暂停，停止循环
    if (!isAnimating) {
        return;
    }

    // 更新状态
    updateState();

    // 绘制大鹅
    drawGoose();

    // 更新调试信息
    updateDebugInfo();

    // 继续循环
    animationRequestId = requestAnimationFrame(animate);
}

/**
 * 更新调试信息
 */
function updateDebugInfo() {
    debugState.textContent = goose.state;
    debugPos.textContent = `${Math.round(goose.x)},${Math.round(goose.y)}`;
}

// ==================== 窗口事件处理 ====================


/**
 * 点击大鹅时切换状态（调试用）
 */
canvas.addEventListener('click', (e) => {
    // 获取点击位置（相对于canvas）
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 检查是否点击在大鹅区域内
    if (isPointInGoose(x, y)) {
        console.log('Goose clicked!');

        // 尝试播放叫声（音频文件暂时不存在，捕获错误防止报错）
        try {
            const honkSound = document.getElementById('goose-honk');
            if (honkSound) {
                honkSound.currentTime = 0;
                honkSound.play().catch(e => console.log('Audio play failed (expected):', e));
            }
        } catch (error) {
            console.log('Audio error (expected):', error);
        }

        // 如果当前是HARASSING状态，点击中断，回到WANDERING
        if (goose.state === GooseState.HARASSING) {
            goose.state = GooseState.WANDERING;
            return;
        }

        // 显示"嘎！"文字，持续60帧
        gaText.visible = true;
        gaText.timer = 60;
    }
});

/**
 * 处理鼠标按下事件（开始拖拽）
 */
canvas.addEventListener('mousedown', (e) => {
    // 获取鼠标位置（相对于canvas）
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 检查是否点在大鹅区域内
    if (isPointInGoose(x, y)) {
        // 开始拖拽
        isDragging = true;

        // 计算鼠标相对于大鹅左上角的偏移
        dragOffsetX = x - goose.x;
        dragOffsetY = y - goose.y;

        // 拖拽时大鹅上浮10px（模拟悬空感）
        goose.renderOffsetY = -10;

        // 拖拽时关闭鼠标穿透（确保能接收鼠标事件）
        if (ipcRenderer) {
            ipcRenderer.send('set-ignore-mouse-events', false);
        }

        // 防止事件冒泡（避免触发其他点击事件）
        e.stopPropagation();
        e.preventDefault();

        console.log('Drag started');
    }
});

/**
 * 处理鼠标移动事件（拖拽中）
 */
document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;

    // 获取鼠标位置（相对于canvas）
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 更新大鹅位置（减去偏移量）
    goose.x = Math.max(0, Math.min(screenWidth - GOOSE_SIZE, x - dragOffsetX));
    goose.y = Math.max(0, Math.min(screenHeight - GOOSE_SIZE, y - dragOffsetY));

    // 确保大鹅在屏幕边界内
    goose.x = Math.max(0, Math.min(screenWidth - GOOSE_SIZE, goose.x));
    goose.y = Math.max(0, Math.min(screenHeight - GOOSE_SIZE, goose.y));

    // 更新全局鼠标位置
    mousePos.x = x;
    mousePos.y = y;

    e.stopPropagation();
    e.preventDefault();
});

/**
 * 处理鼠标释放事件（结束拖拽）
 */
document.addEventListener('mouseup', (e) => {
    if (!isDragging) return;

    // 结束拖拽
    isDragging = false;

    // 恢复大鹅的垂直偏移
    goose.renderOffsetY = 0;

    // 恢复鼠标穿透控制（根据当前鼠标位置）
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    updateMouseIgnore(x, y);

    // 拖拽结束后回到WANDERING状态
    goose.state = GooseState.WANDERING;

    e.stopPropagation();
    e.preventDefault();

    console.log('Drag ended');
});

/**
 * 检查点是否在大鹅区域内
 */
function isPointInGoose(x, y) {
    // 简化检测：检查是否在 canvas 区域内
    // 在实际应用中，可以更精确地检测大鹅形状
    const gooseX = goose.x;
    const gooseY = goose.y;

    return x >= gooseX && x <= gooseX + GOOSE_SIZE &&
           y >= gooseY && y <= gooseY + GOOSE_SIZE;
}

/**
 * 更新鼠标穿透状态
 */
function updateMouseIgnore(mouseX, mouseY) {
    const inGooseArea = isPointInGoose(mouseX, mouseY);

    // 如果在大鹅区域内，禁用穿透（可以点击）
    // 如果在透明区域，启用穿透（点击穿透到下层应用）
    if (ipcRenderer) {
        ipcRenderer.send('set-ignore-mouse-events', !inGooseArea);
    }
}

// ==================== 初始化 ====================

/**
 * 初始化大鹅位置和方向
 */
function initGoose() {
    // 在屏幕范围内随机初始化位置
    goose.x = Math.random() * (screenWidth - GOOSE_SIZE);
    goose.y = Math.random() * (screenHeight - GOOSE_SIZE);
    goose.direction = Math.random() * Math.PI * 2;
    goose.state = GooseState.WANDERING;
    goose.flipX = 1;

    // 初始化动画属性
    goose.currentAnimation = ANIMATION_ROWS.WALK_RIGHT;
    goose.currentFrame = 0;
    goose.frameTimer = 0;
    goose.frameSpeed = (ANIMATION_SPEEDS[ANIMATION_ROWS.WALK_RIGHT] || 0.01665) * speedMultiplier;
    goose.animationComplete = false;

    // 初始化其他动画参数
    goose.idleTimer = 0;
    goose.idleAnimationType = ANIMATION_ROWS.LOOK_RIGHT;
    goose.idleDuration = 0;
    goose.walkCycle = 0;
    goose.clickedTimer = 0;
    goose.harassingTimer = 0;
    goose.renderOffsetX = 0;
    goose.renderOffsetY = 0;
}

/**
 * 启动应用
 */
function startApp() {
    console.log(`Starting app: ipcRenderer exists=${!!ipcRenderer}`);
    // 设置 Canvas 尺寸
    updateCanvasSize();

    initGoose();
    animate();
    console.log('Goose desktop pet started!');

    // 监听窗口大小变化，更新 Canvas 尺寸和屏幕尺寸
    window.addEventListener('resize', updateCanvasSize);

    // 监听鼠标移动，更新穿透状态和鼠标位置
    document.addEventListener('mousemove', (e) => {
        // 相对于 canvas 的坐标
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // 如果不是拖拽状态，更新鼠标穿透
        if (!isDragging) {
            updateMouseIgnore(x, y);
        }

        // 更新全局鼠标位置（用于CHASING状态）
        mousePos.x = x;
        mousePos.y = y;
    });

    // 监听右键菜单事件
    canvas.addEventListener('contextmenu', (e) => {
        // 检查是否点在大鹅区域内
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (isPointInGoose(x, y)) {
            console.log('Right-click on goose detected');
            // 发送显示右键菜单的请求到主进程
            console.log(`ipcRenderer exists: ${!!ipcRenderer}`);
            if (ipcRenderer) {
                // 传递当前动画状态和速度倍数给主进程
                console.log(`=== SENDING SHOW-CONTEXT-MENU ===`);
                console.log(`Current speedMultiplier: ${speedMultiplier} (type: ${typeof speedMultiplier})`);
                console.log(`Sending show-context-menu: isAnimating=${isAnimating}, speedMultiplier=${speedMultiplier}`);
                ipcRenderer.send('show-context-menu', isAnimating, speedMultiplier);
            }
            e.preventDefault(); // 阻止默认的右键菜单
        }
    });

    // IPC监听：切换动画暂停/恢复
    if (ipcRenderer) {
        ipcRenderer.on('toggle-animation', (_event, shouldPause) => {
            if (shouldPause && isAnimating) {
                // 暂停动画
                isAnimating = false;
                if (animationRequestId) {
                    cancelAnimationFrame(animationRequestId);
                    animationRequestId = null;
                }
                console.log('Animation paused');
            } else if (!shouldPause && !isAnimating) {
                // 恢复动画
                isAnimating = true;
                animate(); // 重新启动动画循环
                console.log('Animation resumed');
            }
        });

        // IPC监听：速度倍数变化
        ipcRenderer.on('speed-multiplier-changed', (_event, multiplier) => {
            console.log(`=== SPEED MULTIPLIER CHANGED EVENT FIRED ===`);
            console.log(`Received speed-multiplier-changed event: multiplier=${multiplier}, current multiplier=${speedMultiplier}`);
            const oldMultiplier = speedMultiplier;
            speedMultiplier = multiplier;
            console.log(`Speed multiplier changed from ${oldMultiplier} to ${multiplier}x`);
            console.log(`goose.speed getter will now return: ${BASE_SPEED * speedMultiplier}`);
            // 更新动画速度
            const oldFrameSpeed = goose.frameSpeed;
            goose.frameSpeed = (ANIMATION_SPEEDS[goose.currentAnimation] || 0.01665) * speedMultiplier;
            console.log(`Updated frameSpeed: ${oldFrameSpeed} -> ${goose.frameSpeed} (animation: ${goose.currentAnimation})`);
            // 强制重绘以立即看到效果
            drawGoose();
        });
    }
}

// 页面加载完成后启动
window.addEventListener('load', startApp);