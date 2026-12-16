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
7. **新增关卡图片标准规范（所有 Agent / CLI 必守）**：
   - **图片生成渠道规范（Google Flow）**：
     - 后续所有新增游戏原画/关卡图/猫窝场景图，**统一优先通过内置浏览器调用 Google Flow（`https://labs.google/fx/tools/flow`）生成**，输出高分辨率竖版（9:16）或对应目标比例原图后再进入本地裁切与编码流水线。
   - **图片规格与编码铁律（严防鸿蒙/移动端拒解）**：
     - 严格输出 `1080×1920`（9:16 居中裁切，严禁拉伸）、8-bit sRGB **标准 `4:2:0` 色度采样**（JPEG SOF 采样因子 `[(1,2,2),(2,1,1),(3,1,1)]`）的优化 JPEG。
     - **严禁使用 `ffmpeg` 默认参数直接输出非标准采样（如 `1×2/1×2/1×2` 或 `4:4:4`）**，统一使用 Pillow（`convert('RGB')` + `subsampling='4:2:0'`、`quality=92`、`optimize=True`）导出；对原生分辨率低于 `1080×1920` 的老图须使用 AI 插画超分（如 `realesrgan-x4plus-anime`）后再 3:1 超采样缩至 `1080×1920`，避免传统直接放大导致画面发糊。
     - 入库前必须完成 4 角无水印检查（清除「豆包 AI 生成」等水印）、视觉去重与 SHA-256 唯一性校验；严禁回退或新建 `public/puzzles/thumbs/` 缩略图目录。
   - **画作编号、插入排序与难度规范**：
     - 新增原画按现有最大画作编号顺延分配固定 `picture` 文件名（如 `public/puzzles/level-201.jpg` 起），**不改动已发布旧图的文件编号**；在 `src/data/levels.ts` 中以 `[picture, name, side, stars]` 分散插入中前后各章（避免同画风/同色系连排），并同步补足 `chapters`（`chapters.length === Math.ceil(levels.length / 10)`）。
     - 全部关卡严格采用 `N×N` 等比方格（`3×3`~`9×9`，禁用 `5×6`/`6×7`），1–5★ 以画作视觉拼图混淆度为主评级，并严格遵守星级网格铁律：**5★ 必须为 `8×8` 或 `9×9`**，**1★ 必须为小网格（`3×3`~`5×5`，严禁 `8×8`/`9×9` 等大盘）**；限时（`180s / 210s / 270s`）与金币（`levelRewardCoins`）走自动联动公式；压轴关「百猫大集合」「喵星合唱团」维持 `9×9`、5★、`270s`。
     - 如因插关调整老关顺序，需确保 `src/core/storage.ts` 老存档兼容迁移安全（严禁无兜底的 `Map.get(...)!` 非空断言）。
   - **主包 / CDN 红线与发布同步清单**：
     - `level-01.jpg` ~ `level-10.jpg` 随主包打包，10 张合计 `<= 2.10 MB`，`dist-tt` 主包严格 `< 4 MB`。
     - 第 11 号起画作仅通过 `pnpm build:tt` 导出到 `dist-cdn/puzzles/`（`1080×1920` Q92 原画）与 `dist-cdn/cards/`（`405×720` Q84 3× 轻量精准卡图，约 45–55 KB/张，零占用 `dist-tt`），同时自动计算 SHA-256 前 8 位短哈希注入 `dist-tt/game.js`（运行时自动拼 `?v=<hash>` 穿透 CDN 强缓存）。
     - 每次新增或重编码远端图片后，必须依次执行：① `pnpm build:tt` 重新生成卡图并注入哈希 → ② `rsync -az --delete dist-cdn/puzzles/ root@156.238.254.108:/var/www/pinhaomao/puzzles/` 与 `rsync -az --delete --exclude='.manifest.json' dist-cdn/cards/ root@156.238.254.108:/var/www/pinhaomao/cards/` 并确保远端文件权限 `644` → ③ `curl -sI` 抽检带 `?v=<hash>` 的公网 URL 返回 `HTTP/2 200` 且 `content-length` 一致 → ④ 重新编译抖音开发者工具。
     - 同步更新 `src/core/levelValidator.ts`、全部相关单测（含 `tests/levels.test.ts` 的 `1080×1920` + 标准 `4:2:0` SOF 校验）及 `SPEC.md`。
