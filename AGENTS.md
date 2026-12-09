# AGENTS.md - 《拼好猫》开发准则

1. **规范为准**：所有产品设计与架构决策以根目录 `SPEC.md` 为唯一事实来源。
2. **禁止旋转铁律**：拼图核心逻辑和 UI 严禁出现任何碎片旋转功能（无旋转按钮、无点击旋转、无角度状态）。
3. **代码与渲染解耦**：
   - `src/core/` 与 `src/data/` 必须是纯 TypeScript，零 DOM、零 Canvas、零 `window`/`tt` 直接依赖，确保可直接在 Node/Vitest 下完整单测。
   - 所有平台能力（Canvas、图片加载、指针输入、存储、震动、激励视频）必须通过 `src/platform/adapter.ts` 访问。
4. **抖音小游戏兼容性**：
   - 严禁在运行时依赖 HTML DOM UI（如用 DOM `<button>` 做游戏界面）；全部游戏 UI 必须在 Canvas 2D 内自绘并做好精确点击区域命中检测。
   - `src/platform/ttAdapter.ts` 中需安全兼容抖音小游戏 API（如 `tt.createCanvas()`、`tt.createImage()`、`tt.getSystemInfoSync()`、`tt.onTouchStart/Move/End/Cancel`、`tt.getStorageSync/setStorageSync`、`tt.vibrateShort`）。
5. **关卡与拼图核心红线**：
   - `src/data/levels.ts` 的每一关都必须通过 `tests/levels.test.ts` 的严格校验（合法网格尺寸、对应图片文件存在、唯一关卡 ID）。
   - `src/core/puzzleEngine.ts` 必须通过严格的交换/连体块平移不变量测试：任意合法移动后，所有方块仍构成棋盘双射（零重叠、零越界）、正确相邻块自动合体、全盘连通即通关，且开局洗牌初始合体边数为 0。
6. **验证要求**：
   - 每次改动结束后必须执行：`pnpm typecheck`、`pnpm test`、`pnpm build:web`、`pnpm build:tt`，全部零错误通过才算完成。
