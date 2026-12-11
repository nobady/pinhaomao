# 《拼好猫》猫窝「猫树多风格」AI 生图提示词手册

> 本文档用于为《拼好猫》猫窝生成**零代码改坐标、即换即用**的多主题四层猫树外观（全景 9:16 主图 + 配套 1F–4F 单层 16:10 室内图）。所有构图红线均严格对应 `src/render/catHomeScene.ts` 与 `src/render/catTowerRoam.ts` 中的真实归一化坐标，新主题皮肤直接替换即可与猫咪漫步、上下 L 型楼梯及 11 槽自由家具摆放严丝合缝。

---

## 一、硬性对齐规范（生成前必读）

### 1. 画幅与目标分辨率

| 资源类型 | 对应游戏文件 | 画面比例 | 建议接入分辨率 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| **全景四层猫树底图** | `public/cats/cat-house-4f-bg.jpg` | `9:16` 竖版 | `720 × 1280` | 程序校验 `w >= 600 && h >= 1000` |
| **1F–4F 单层室内底图** | `public/cats/sub/room-1f.jpg` ~ `room-4f.jpg` | `16:10` 横版 | `1152 × 720` | 程序校验 `w >= 500 && h >= 500 && w >= h * 0.92` |

### 2. 全景猫树（9:16）结构与坐标锁定红线

所有全景猫树必须严格保持**正面平视 4 层纵切面树屋（Dollhouse Cutaway）**结构，顶层屋顶带**一对对称圆润的猫耳轮廓**：

- **横向室内活动跨度**：室内净宽严格居中，占据画面宽度的 **`29% ~ 71%`**（`HOUSE_MIN_NX = 0.29`，`HOUSE_MAX_NX = 0.71`），左右树干柱与外轮廓落在两侧留白区。
- **纵向四层楼板与猫咪行走基线（`FLOOR_ZONES` / `FLOOR_WALK_NY`）**：

| 楼层 | 天花板 `ceilNy` | 墙脚线 `backNy` | 猫咪行走基线 `walkNy` | 楼板底沿 `bottomNy` | 楼梯侧 `stairSide` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **4F · 观景阁楼层** | `34.5%` | `41.5%` | `43.2%` | `44.8%` | 右侧入口（接 3F→4F） |
| **3F · 休息层** | `44.8%` | `54.8%` | `56.6%` | `58.8%` | 右侧上楼（3F→4F） |
| **2F · 玩耍层** | `58.8%` | `67.8%` | `70.2%` | `72.5%` | 左侧上楼（2F→3F） |
| **1F · 生活层** | `72.5%` | `80.8%` | `83.6%` | `86.2%` | 右侧上楼（1F→2F） |

- **交错 L 型转角木梯方向严格锁定（`HOUSE_STAIRS`）**：
  - **1F → 2F**：**右侧**（起点 `nx 0.58, ny 0.822` → 转角平台 `0.68, 0.768` → 顶口 `0.64, 0.695`）
  - **2F → 3F**：**左侧**（起点 `nx 0.43, ny 0.688` → 转角平台 `0.32, 0.630` → 顶口 `0.35, 0.560`）
  - **3F → 4F**：**右侧**（起点 `nx 0.57, ny 0.555` → 转角平台 `0.68, 0.495` → 顶口 `0.64, 0.428`）
  - 严禁反转楼梯左右方向或改成垂直爬梯，否则猫咪爬楼动画会穿模。
- **室内绝对空置干净**：**不画任何猫、不画沙发/床/猫爬架/茶几等家具、不画文字/数字/边框/水印**，所有地板和墙面留白交给程序动态摆放家具和 6 只自由漫步猫咪。

### 3. 单层室内图（16:10，1F–4F）透视与踢脚线对齐红线

单层室内图用于进入单层后的宽幅漫游、缩放与 11 槽家具自由摆放，必须遵守以下几何参数：

- **视角**：正面平视、轻微对称一点透视（Gentle Front-Facing One-Point Perspective），左右两侧以树干/墙角立柱自然收边，地板向前景展开呈梯形。
- **踢脚线高度（`FLOOR_BASEBOARD_RATIO`）**：墙面与木地板交界的踢脚线严格落在画面高度约 **`71.5% ~ 76.2%`** 处（底部 **`23.8% ~ 28.5%`** 为温润透视木地板区，供猫咪四足漫步与家具放置）。
- **逐层窗户、楼梯与可用地板梯形（`FLOOR_WINDOW_NX` / `FLOOR_TRAPEZOID`）**：

| 楼层 | 踢脚线位置 | 主窗位置 (`FLOOR_WINDOW_NX`) | 楼梯/门洞位置 | 地板后沿可用宽度 (`backL..backR`) | 地板前沿可用宽度 (`frontL..frontR`) |
| :--- | :---: | :--- | :--- | :---: | :---: |
| **1F 生活层** | `71.5%` | 居中（`50%`） | 左侧矮拱门/树柱、**右侧上楼木梯** | `23.5% ~ 70.5%` | `7.5% ~ 92.5%` |
| **2F 玩耍层** | `72.2%` | 左副窗 `33%` + 右主窗 `67%` | **左侧上楼木梯**、右侧树干立柱 | `24.5% ~ 82.5%` | `7.5% ~ 92.5%` |
| **3F 休息层** | `76.2%` | 偏左大窗（`36%`） | 左侧树干立柱、**右侧上楼木梯** | `17.5% ~ 71.5%` | `7.5% ~ 92.5%` |
| **4F 观景阁楼** | `71.5%` | 居中大拱观景窗（`50%`） | 左侧斜梁立柱、**右侧楼梯口护栏** | `20.5% ~ 71.0%` | `7.5% ~ 92.5%` |

### 4. 在 Gemini / Muse 中 100% 锁定结构的方法（强烈推荐）

1. **全景图生成**：在 Gemini / Muse 对话框中先上传仓库现成的 **`public/cats/cat-house-4f-bg.jpg`** 作为构图结构参考图（Composition & Layout Reference），再粘贴下方对应主题的 `9:16` 英文 Prompt，并在开头保留 *"Keep the EXACT 4-story cutaway layout, floor heights, room proportions, cat-ear roof silhouette, and alternating staircase directions from the attached reference image..."* 指令，可实现近乎 100% 的像素级楼层对齐。
2. **单层室内图生成**：生成 1F / 2F / 3F / 4F 时，分别上传 **`public/cats/sub/room-1f.jpg` ~ `room-4f.jpg`** 作为结构参考图 + 刚生成好的该主题全景图作为风格参考图（Style Reference），确保同主题下全景与 4 层室内色彩、木材纹理、窗外风景 100% 统一。
3. **统一画风约束**：全部 5 组主题均遵循《拼好猫》的**宫崎骏/日系治愈马卡龙绘本水彩风**——细腻暖棕/玫瑰棕水彩描线（无厚重纯黑粗线）、柔和明快通透光感、即使夜景主题也保持柔和微光与高可读性，避免暗黑或高饱和霓虹压住猫咪与家具。

---

## 二、5 组主题猫树完整生图提示词

---

### 风格 1：🌸 樱花春庭猫树（Sakura Spring Blossom Treehouse）

- **中文特色**：粉白垂枝樱花铺满硕大树冠，暖粉浅木横梁与雕花猫耳木屋檐相映，微风卷起轻盈樱花瓣飘散在奶桃晨光里；整体明快软糯、春日治愈感拉满，与现有水彩家具的暖木色完美融为一体。
- **English Overview**: Lush weeping pink-and-white sakura canopy crowning a pastel cream-wood 4-story cutaway treehouse with cute cat-ear roof eaves, drifting cherry blossom petals, soft milk-peach morning sky, and airy warm spring sunlight.

#### 1.1 全景四层猫树主图（9:16，参考图：`public/cats/cat-house-4f-bg.jpg`）

```text
Keep the EXACT 4-story cutaway treehouse architecture, floor level heights, central room width (29%-71% horizontally), cute twin cat-ear roof silhouette, and alternating L-shaped wooden staircase positions from the attached reference image (1F-to-2F stairs on the RIGHT, 2F-to-3F stairs on the LEFT, 3F-to-4F stairs on the RIGHT).

Transform the entire treehouse into a dreamy "Sakura Spring Blossom Treehouse" theme:
- Style: Cozy Japanese Ghibli-inspired pastel storybook watercolor illustration, delicate thin warm rose-brown linework (NO thick black outlines), luminous soft morning light, hand-painted watercolor washes.
- Exterior & Canopy: An enormous, lush weeping sakura cherry blossom tree with layered clouds of pale blush-pink and snowy-white blossoms, soft sage-green spring buds, gentle falling sakura petals, warm honey-peach bark wrapped with delicate warm fairy string lights, and a soft pastel butter-cream and blush-pink spring sky with fluffy morning clouds.
- Roof & Facade: Charming pastel rose-shingled roof with two rounded cat-ear gables, pale sakura-wood beams, scalloped cream trim, and tiny blossom garlands tucked under the eaves.
- 4 Empty Interior Floors (strictly keep all rooms EMPTY and uncluttered):
  * 4F Attic (top, y 34.5%-44.8%): Arched central blossom-framed lookout window, vaulted pale birch ceiling, wooden railing on the right for the stair opening, clean warm light-oak floor.
  * 3F Resting Floor (y 44.8%-58.8%): Large left-side window looking out at pink sakura branches, soft cream-blush plaster walls, clean light-wood floor, wooden stairs on the RIGHT going up to 4F.
  * 2F Play Floor (y 58.8%-72.5%): Twin sunny windows (left and right-center) framed by fluttering petals, warm cream-apricot paneling, clean light-wood floor, wooden stairs on the LEFT going up to 3F.
  * 1F Living Floor (bottom, y 72.5%-86.2%): Cozy arched doorway on the left edge, centered window showing a sunlit clover-and-petal garden, warm cream wainscoting, clean light-oak floor, wooden stairs on the RIGHT going up to 2F.
- Ground Base (bottom 14%): Lush pastel spring grass dotted with fallen sakura petals, tiny white daisies, and warm sunlit moss around the tree roots.

Strict Technical Requirements:
- Aspect ratio 9:16 vertical.
- COMPLETELY EMPTY ROOMS: NO cats, NO animals, NO people, NO furniture (no beds, sofas, tables, rugs, cat trees, bowls, or clutter).
- NO text, NO numbers, NO UI icons, NO frames, NO watermarks.
```

#### 1.2 配套 1F–4F 单层室内图（16:10，参考图：`room-1f~4f.jpg` + 上方全景图）

- **通用风格替换词（Style Tokens）**：`Sakura Spring Blossom interior, soft blush-cream plaster walls with faint watercolor sakura petal motif, pale sakura-oak wainscoting and warm honey-blonde perspective wood floorboards, delicate drooping pink cherry blossoms visible outside the window against a luminous pastel morning sky, soft floating petal flecks in warm shafts of spring sunlight`
- **完整模板 Prompt（按楼层替换 `{FLOOR_SPEC}` 即可逐张生成）**：

```text
Keep the EXACT front-facing gentle one-point perspective, wall-to-floor baseboard line height, wooden floor trapezoid proportions, side tree-trunk pillars, window placement, and staircase position from the attached room reference image.

Repaint this room in the "Sakura Spring Blossom Treehouse" watercolor storybook style matching the attached panoramic treehouse:
- Art Style: Cozy Japanese storybook watercolor, thin warm rose-brown linework (NO thick black outlines), bright airy pastel morning sunlight, soft hand-painted paper grain.
- Materials & Palette: Soft blush-cream plaster upper walls, pale sakura-wood wainscoting, warm honey-blonde perspective wooden floorboards occupying the bottom ~24-28% below the baseboard, delicate cherry blossom garlands along the top wooden ceiling beam.
- Floor-Specific Layout ({FLOOR_SPEC}):
  * [For 1F room-1f.jpg]: Baseboard at ~71.5% height; centered sunny window showing blooming pink sakura branches and sunlit meadow; cute pastel-pink arched doorway on the far left; light-wood staircase going up on the far right.
  * [For 2F room-2f.jpg]: Baseboard at ~72.2% height; two sunny windows (left-center and right-center) framed by fluttering cherry blossom boughs; light-wood staircase going up on the far left; rounded tree-bark pillar on the far right.
  * [For 3F room-3f.jpg]: Baseboard at ~76.2% height; large cozy window on the left-center opening onto dense soft-pink sakura canopy; rounded warm bark pillar on the far left; light-wood staircase going up on the far right.
  * [For 4F room-4f.jpg]: Baseboard at ~71.5% height; cozy sloped attic timber beams overhead, large centered cat-ear arched lookout window overlooking pink treetops and pastel spring clouds; wooden stair guardrail opening on the far right.

Strict Technical Requirements:
- Aspect ratio 16:10 horizontal.
- COMPLETELY EMPTY ROOM: NO cats, NO furniture, NO rugs, NO cushions, NO plants on the floor, NO text, NO watermark.
```

---

### 风格 2：🌙 星月童话水晶树（Starlight Moonbeam Crystal Treehouse）

- **中文特色**：淡薰衣草星云天空与柔光银河作伴，屋顶缀以猫耳弯月拱窗与垂落紫藤花瀑，树梢悬挂暖金星灯与晶莹水彩小星辰；**刻意保持明亮治愈的柔紫奶白夜色**，绝不阴沉发黑，让室内猫咪与暖色家具在星辉下清透发光。
- **English Overview**: Luminous pastel lavender-periwinkle twilight sky with gentle milky-way stardust, cascading wisteria vines, glowing warm-gold star lanterns, crescent-moon cat-ear gable details, and bright cozy moonlit cream interiors (dreamy and airy, never dark or gloomy).

#### 2.1 全景四层猫树主图（9:16，参考图：`public/cats/cat-house-4f-bg.jpg`）

```text
Keep the EXACT 4-story cutaway treehouse architecture, floor level heights, central room width (29%-71% horizontally), cute twin cat-ear roof silhouette, and alternating L-shaped wooden staircase positions from the attached reference image (1F-to-2F stairs on the RIGHT, 2F-to-3F stairs on the LEFT, 3F-to-4F stairs on the RIGHT).

Transform the entire treehouse into a luminous, healing "Starlight Moonbeam Crystal Treehouse" theme (BRIGHT, pastel, airy fairy-tale twilight — NOT dark or gloomy):
- Style: Cozy Japanese storybook watercolor illustration, delicate thin warm plum-brown linework (NO thick black outlines), soft glowing pastel washes, dreamy magical warmth.
- Exterior & Canopy: A graceful silver-lavender fairytale tree crowned with cascading soft-lilac wisteria blossoms, shimmering translucent pastel crystal leaves, tiny glowing warm-gold star lanterns, and golden crescent-moon charms. Background sky is a luminous pastel lavender, misty periwinkle-blue, and soft peach-horizon nebula dotted with gentle golden stars and a soft glowing pastel crescent moon.
- Roof & Facade: Dreamy periwinkle-lavender scalloped roof with twin rounded cat-ear gables inlaid with delicate gold crescent trims, pearlescent cream-silver wood beams, and softly glowing warm honey fairy lights outlining the eaves.
- 4 Empty Interior Floors (strictly keep all rooms BRIGHT, warmly lit, and EMPTY):
  * 4F Attic (top, y 34.5%-44.8%): Large centered arched starry observatory window overlooking the pastel nebula sky, warm cream-lavender ceiling beams with tiny hanging star string lights, wooden stair railing on the right, clean warm pale-maple floor.
  * 3F Resting Floor (y 44.8%-58.8%): Large left-side moonlit window framed by drooping lilac wisteria, cozy soft butter-cream and pale-lavender walls glowing warmly, clean pale-maple floor, wooden stairs on the RIGHT going up to 4F.
  * 2F Play Floor (y 58.8%-72.5%): Twin arched windows (left and right-center) showing starry twilight and floating golden fireflies, warm cream-ivory wainscoting, clean pale-wood floor, wooden stairs on the LEFT going up to 3F.
  * 1F Living Floor (bottom, y 72.5%-86.2%): Cute arched doorway on the left edge, centered window revealing glowing moonflowers and soft mist, bright cozy warm-cream walls, clean light-wood floor, wooden stairs on the RIGHT going up to 2F.
- Ground Base (bottom 14%): Soft moonlit pastel-mint and lavender-tinted meadow with tiny luminous starflowers, smooth pastel pebbles, and gentle glowing firefly dots.

Strict Technical Requirements:
- Aspect ratio 9:16 vertical.
- Keep interior walls bright warm cream/butter-ivory with soft golden glow so future sprites and furniture stand out clearly.
- COMPLETELY EMPTY ROOMS: NO cats, NO animals, NO people, NO furniture, NO rugs, NO clutter, NO text, NO numbers, NO UI icons, NO watermarks.
```

#### 2.2 配套 1F–4F 单层室内图（16:10，参考图：`room-1f~4f.jpg` + 上方全景图）

- **通用风格替换词（Style Tokens）**：`Starlight Moonbeam Crystal interior, bright cozy warm-cream and pale-lavender watercolor walls illuminated by warm golden fairy-light ambiance, pearlescent pale-birch trim with tiny etched golden stars, warm honey-maple perspective floorboards, luminous pastel periwinkle starry sky with cascading lilac wisteria and tiny glowing crystal stars visible outside the windows (never dark)`
- **完整模板 Prompt（按楼层替换 `{FLOOR_SPEC}`）**：

```text
Keep the EXACT front-facing gentle one-point perspective, wall-to-floor baseboard line height, wooden floor trapezoid proportions, side tree-trunk pillars, window placement, and staircase position from the attached room reference image.

Repaint this room in the bright, healing "Starlight Moonbeam Crystal Treehouse" watercolor storybook style matching the attached panoramic treehouse:
- Art Style: Cozy Japanese storybook watercolor, thin warm plum-brown linework (NO thick black outlines), luminous warm interior lantern glow contrasting gently with a dreamy pastel lavender-blue starry twilight outside (bright and clear, NOT dark).
- Materials & Palette: Bright warm butter-cream and soft mist-lavender walls, pale pearlescent wood wainscoting with tiny delicate gold star accents, clean warm honey-maple perspective wooden floorboards occupying the bottom ~24-28% below the baseboard, tiny warm-gold fairy lights draped gently along the upper ceiling beam.
- Floor-Specific Layout ({FLOOR_SPEC}):
  * [For 1F room-1f.jpg]: Baseboard at ~71.5% height; centered arched window overlooking glowing moonflowers and lavender mist; pastel moon-arched doorway on the far left; warm light-wood staircase going up on the far right.
  * [For 2F room-2f.jpg]: Baseboard at ~72.2% height; two arched windows (left-center and right-center) showing cascading wisteria vines and soft starlight; warm light-wood staircase going up on the far left; silver-lavender bark pillar on the far right.
  * [For 3F room-3f.jpg]: Baseboard at ~76.2% height; large cozy window on the left-center looking out at glowing crystal leaves and a pastel crescent moon; silver-lavender bark pillar on the far left; warm light-wood staircase going up on the far right.
  * [For 4F room-4f.jpg]: Baseboard at ~71.5% height; slanted attic beams adorned with dainty golden star garlands, large centered observatory arch window framing pastel lavender nebula clouds and twinkling gold stars; wooden stair guardrail opening on the far right.

Strict Technical Requirements:
- Aspect ratio 16:10 horizontal.
- COMPLETELY EMPTY ROOM: NO cats, NO furniture, NO rugs, NO cushions, NO floor decor, NO text, NO watermark.
```

---

### 风格 3：🍁 秋日枫糖木屋树（Autumn Maple Honey Treehouse）

- **中文特色**：暖焦糖、蜜橙与琥珀红交织的枫叶大树冠，蜂蜜橡木质感横梁与秋实小装饰，屋檐挂着暖橙色小灯串与迷你小南瓜/橡果点缀，在柔和金色秋阳中透出烘焙枫糖般的松弛暖意。
- **English Overview**: Warm caramel-amber and honey-orange maple leaf canopy, golden-oak storybook timber beams, tiny decorative acorns and mini pumpkins along the exterior eaves, glowing amber string lights, and crisp golden-hour autumn sunlight.

#### 3.1 全景四层猫树主图（9:16，参考图：`public/cats/cat-house-4f-bg.jpg`）

```text
Keep the EXACT 4-story cutaway treehouse architecture, floor level heights, central room width (29%-71% horizontally), cute twin cat-ear roof silhouette, and alternating L-shaped wooden staircase positions from the attached reference image (1F-to-2F stairs on the RIGHT, 2F-to-3F stairs on the LEFT, 3F-to-4F stairs on the RIGHT).

Transform the entire treehouse into a cozy "Autumn Maple Honey Treehouse" theme:
- Style: Cozy Japanese Ghibli-inspired pastel storybook watercolor illustration, delicate thin warm cinnamon-brown linework (NO thick black outlines), golden-hour honey sunlight, soft watercolor washes.
- Exterior & Canopy: A grand, lush autumn maple tree bursting with soft pastel-amber, warm honey-gold, apricot-orange, and muted terracotta-maple foliage, drifting maple leaves in the breeze, rich warm-cinnamon tree bark draped with glowing amber bulb string lights, and a clear warm golden-apricot and soft cream-blue autumn afternoon sky.
- Roof & Facade: Charming chestnut-and-honey shingled roof with two rounded cat-ear gables, warm honey-oak beams, tiny cute decorative autumn garlands of maple leaves, acorns, and miniature pastel pumpkins tucked neatly along the exterior roof eaves and outer branch ledges.
- 4 Empty Interior Floors (strictly keep all rooms EMPTY and uncluttered):
  * 4F Attic (top, y 34.5%-44.8%): Centered arched lookout window looking out over golden maple treetops, warm honey-cedar sloped ceiling beams, wooden railing on the right for the stair opening, clean warm honey-oak floor.
  * 3F Resting Floor (y 44.8%-58.8%): Large left-side window framed by glowing orange-gold maple leaves, cozy warm oat-cream plaster walls, clean honey-oak floor, wooden stairs on the RIGHT going up to 4F.
  * 2F Play Floor (y 58.8%-72.5%): Twin sunny windows (left and right-center) bathing the room in soft amber sunbeams, warm vanilla-caramel wainscoting, clean honey-oak floor, wooden stairs on the LEFT going up to 3F.
  * 1F Living Floor (bottom, y 72.5%-86.2%): Cozy rounded wooden arched doorway on the left edge, centered window showing a sunlit leaf-strewn autumn path, warm butter-cream walls, clean honey-oak floor, wooden stairs on the RIGHT going up to 2F.
- Ground Base (bottom 14%): Soft golden-olive autumn grass carpeted with fallen maple leaves, tiny mushrooms, and two miniature pumpkins resting gently near the mossy tree roots.

Strict Technical Requirements:
- Aspect ratio 9:16 vertical.
- COMPLETELY EMPTY ROOMS: NO cats, NO animals, NO people, NO furniture (no beds, sofas, tables, rugs, cat trees, or floor items).
- NO text, NO numbers, NO UI icons, NO frames, NO watermarks.
```

#### 3.2 配套 1F–4F 单层室内图（16:10，参考图：`room-1f~4f.jpg` + 上方全景图）

- **通用风格替换词（Style Tokens）**：`Autumn Maple Honey interior, warm oat-cream plaster walls with gentle golden-hour sunlight patches, honey-oak wood wainscoting and warm caramel-blonde perspective wooden floorboards, glowing amber and apricot maple leaves framed outside the sunlit windows, delicate acorn and warm-amber fairy light garlands along the top timber beam`
- **完整模板 Prompt（按楼层替换 `{FLOOR_SPEC}`）**：

```text
Keep the EXACT front-facing gentle one-point perspective, wall-to-floor baseboard line height, wooden floor trapezoid proportions, side tree-trunk pillars, window placement, and staircase position from the attached room reference image.

Repaint this room in the "Autumn Maple Honey Treehouse" watercolor storybook style matching the attached panoramic treehouse:
- Art Style: Cozy Japanese storybook watercolor, thin warm cinnamon-brown linework (NO thick black outlines), golden autumn afternoon sunbeams, cozy warm bakery-like palette.
- Materials & Palette: Soft oat-cream and pale apricot upper walls, honey-oak wainscoting, warm golden-caramel perspective wooden floorboards occupying the bottom ~24-28% below the baseboard, tiny warm-amber string lights and a dainty maple-leaf garland along the upper wood beam.
- Floor-Specific Layout ({FLOOR_SPEC}):
  * [For 1F room-1f.jpg]: Baseboard at ~71.5% height; centered sunlit window looking out at golden autumn foliage and drifting maple leaves; warm arched wood doorway on the far left; honey-oak staircase going up on the far right.
  * [For 2F room-2f.jpg]: Baseboard at ~72.2% height; two sunny windows (left-center and right-center) framed by amber-gold maple branches; honey-oak staircase going up on the far left; warm cinnamon tree-bark pillar on the far right.
  * [For 3F room-3f.jpg]: Baseboard at ~76.2% height; large cozy window on the left-center showcasing glowing honey-orange maple canopy in golden-hour light; warm cinnamon bark pillar on the far left; honey-oak staircase going up on the far right.
  * [For 4F room-4f.jpg]: Baseboard at ~71.5% height; cozy sloped honey-cedar attic beams overhead, large centered arched lookout window overlooking sunlit autumn treetops and warm cream clouds; wooden stair guardrail opening on the far right.

Strict Technical Requirements:
- Aspect ratio 16:10 horizontal.
- COMPLETELY EMPTY ROOM: NO cats, NO furniture, NO rugs, NO cushions, NO floor props, NO text, NO watermark.
```

---

### 风格 4：❄️ 冬日雪绒暖炉树（Winter Snowbell Cocoa Treehouse）

- **中文特色**：屋檐与树梢覆满蓬松软糯的奶白积雪，冬青浆果小花环与松果点缀其间；窗外是清透柔和的霜蓝冬空与轻飘雪粒，室内则被暖黄壁炉感串灯与奶白松木烘托得暖烘烘，冷暖对比精致治愈。
- **English Overview**: Fluffy cream-white snowblanketed cat-ear roof eaves and frosted evergreen branches, cute holly-berry wreaths and pinecones, crisp pastel frost-blue winter sky with gentle snowflakes outside contrasting with glowing warm butter-yellow cocoa-cozy timber interiors.

#### 4.1 全景四层猫树主图（9:16，参考图：`public/cats/cat-house-4f-bg.jpg`）

```text
Keep the EXACT 4-story cutaway treehouse architecture, floor level heights, central room width (29%-71% horizontally), cute twin cat-ear roof silhouette, and alternating L-shaped wooden staircase positions from the attached reference image (1F-to-2F stairs on the RIGHT, 2F-to-3F stairs on the LEFT, 3F-to-4F stairs on the RIGHT).

Transform the entire treehouse into a heartwarming "Winter Snowbell Cocoa Treehouse" theme:
- Style: Cozy Japanese storybook watercolor illustration, delicate thin warm cocoa-brown linework (NO thick black outlines), crisp pastel frost-blue winter atmosphere outside paired with glowing warm butter-cream fireplace ambiance inside.
- Exterior & Canopy: A majestic snow-dusted evergreen pine-and-birch storybook tree topped with thick, fluffy marshmallow-white snow cushions on every branch, tiny frosted pinecones, red holly berries, soft falling watercolor snowflakes, and a luminous pale frost-blue and warm winter-peach horizon sky.
- Roof & Facade: Cozy winter-timber roof with two rounded cat-ear gables piled with soft fluffy cream-white snow, tiny cute icicle droplets, charming holly-and-pine mini wreaths above the exterior eaves, and glowing warm-gold fairy lights strung along every wooden balcony edge.
- 4 Empty Interior Floors (strictly keep all rooms WARM, bright, and EMPTY):
  * 4F Attic (top, y 34.5%-44.8%): Centered arched lookout window with delicate frost-lace corners overlooking snowy treetops, cozy warm cream-pine rafters strung with golden lights, wooden stair railing on the right, clean warm toasted-pine floor.
  * 3F Resting Floor (y 44.8%-58.8%): Large left-side window looking out at gently falling snow and snow-laden pine boughs, soft warm milk-cream walls glowing with cozy amber lantern warmth, clean warm pine floor, wooden stairs on the RIGHT going up to 4F.
  * 2F Play Floor (y 58.8%-72.5%): Twin cozy windows (left and right-center) showing crisp pastel frost-blue sky and fluffy snow branches, warm butter-cream wainscoting, clean warm pine floor, wooden stairs on the LEFT going up to 3F.
  * 1F Living Floor (bottom, y 72.5%-86.2%): Cute snow-framed arched doorway on the left edge, centered window revealing a peaceful snowy garden, warm cocoa-cream paneled walls with gentle amber hearth glow, clean warm pine floor, wooden stairs on the RIGHT going up to 2F.
- Ground Base (bottom 14%): Soft rounded pastel snowdrifts dusted with pale sky-blue shadows, tiny snowdrop flowers, and warm golden light spilling softly from the treehouse onto the snow.

Strict Technical Requirements:
- Aspect ratio 9:16 vertical.
- COMPLETELY EMPTY ROOMS: NO cats, NO animals, NO people, NO furniture (no fireplaces, beds, sofas, rugs, tables, or clutter — keep fireplace feeling purely in the warm golden wall lighting and cozy wood tone).
- NO text, NO numbers, NO UI icons, NO frames, NO watermarks.
```

#### 4.2 配套 1F–4F 单层室内图（16:10，参考图：`room-1f~4f.jpg` + 上方全景图）

- **通用风格替换词（Style Tokens）**：`Winter Snowbell Cocoa interior, cozy warm milk-cream plaster walls bathed in soft golden hearth-like light, pale toasted-pine wainscoting and warm honey-pine perspective wooden floorboards, dainty evergreen pine and red holly-berry mini garlands with warm yellow fairy lights along the upper ceiling beam, frosted windows revealing fluffy snow-covered branches and a clear pastel frost-blue winter sky outside`
- **完整模板 Prompt（按楼层替换 `{FLOOR_SPEC}`）**：

```text
Keep the EXACT front-facing gentle one-point perspective, wall-to-floor baseboard line height, wooden floor trapezoid proportions, side tree-trunk pillars, window placement, and staircase position from the attached room reference image.

Repaint this room in the "Winter Snowbell Cocoa Treehouse" watercolor storybook style matching the attached panoramic treehouse:
- Art Style: Cozy Japanese storybook watercolor, thin warm cocoa-brown linework (NO thick black outlines), inviting contrast between crisp pastel frost-blue snowy scenery outside the windows and warm golden-cream cocoa coziness inside.
- Materials & Palette: Warm milk-cream and pale butter-ivory upper walls, toasted-pine wainscoting, clean warm honey-pine perspective wooden floorboards occupying the bottom ~24-28% below the baseboard, delicate pine-needle and holly-berry garlands with warm golden fairy lights draped along the upper ceiling beam.
- Floor-Specific Layout ({FLOOR_SPEC}):
  * [For 1F room-1f.jpg]: Baseboard at ~71.5% height; centered window with subtle frosted glass corners showing a snowy winter garden and falling snow; cozy arched doorway on the far left; warm pine staircase going up on the far right.
  * [For 2F room-2f.jpg]: Baseboard at ~72.2% height; two sunlit winter windows (left-center and right-center) looking out at fluffy snow-covered evergreen branches; warm pine staircase going up on the far left; snow-dusted warm timber pillar on the far right.
  * [For 3F room-3f.jpg]: Baseboard at ~76.2% height; large cozy window on the left-center framing gentle snowfall and frosty pine needles against pastel blue sky; warm timber pillar on the far left; warm pine staircase going up on the far right.
  * [For 4F room-4f.jpg]: Baseboard at ~71.5% height; cozy slanted winter-chalet attic beams draped with tiny warm yellow lights, large centered arched lookout window overlooking snowy treetops and winter-peach clouds; wooden stair guardrail opening on the far right.

Strict Technical Requirements:
- Aspect ratio 16:10 horizontal.
- COMPLETELY EMPTY ROOM: NO cats, NO furniture, NO rugs, NO fireplaces, NO floor objects, NO text, NO watermark.
```

---

### 风格 5：🍰 云端甜品糖果树（Cloud Patisserie Macaron Treehouse）

- **中文特色**：奶油松饼质感与草莓糖霜滴落的猫耳甜品屋顶，缠绕马卡龙粉、海盐蓝、薄荷绿彩灯串，整棵童话甜品树轻轻漂浮在蓬松棉花糖云海之上；软萌梦幻，与《拼好猫》马卡龙 UI 视觉高度呼应。
- **English Overview**: Fluffy whipped-cream cloud canopy, biscuit-and-strawberry-icing cat-ear patisserie roof, pastel macaron pink/sky-blue/mint fairy lights, and a whimsical pastel candy-wood 4-story treehouse floating gently atop soft marshmallow clouds.

#### 5.1 全景四层猫树主图（9:16，参考图：`public/cats/cat-house-4f-bg.jpg`）

```text
Keep the EXACT 4-story cutaway treehouse architecture, floor level heights, central room width (29%-71% horizontally), cute twin cat-ear roof silhouette, and alternating L-shaped wooden staircase positions from the attached reference image (1F-to-2F stairs on the RIGHT, 2F-to-3F stairs on the LEFT, 3F-to-4F stairs on the RIGHT).

Transform the entire treehouse into an adorable "Cloud Patisserie Macaron Treehouse" theme:
- Style: Cozy Japanese pastel storybook watercolor illustration, delicate thin warm rose-cocoa linework (NO thick black outlines), dreamy soft macaron colors (strawberry milk pink, buttercream lemon, sea-salt sky blue, pistachio mint, taro lavender), airy confectionery charm.
- Exterior & Canopy: A whimsical fairytale patisserie tree whose lush canopy is made of fluffy cotton-candy clouds, pastel sakura-pink and mint-cream cloud puffs, dainty hanging macaron ornaments, tiny pastel sprinkles, and warm glowing pastel bulb string lights. Background is a luminous pastel cotton-candy sky blending sea-salt blue, butter-cream, and soft blush pink with gentle floating clouds and tiny twinkling sparkles.
- Roof & Facade: Adorable waffle-biscuit and strawberry-cream frosting roof with dripping pastel pink icing along the eaves and two rounded cat-ear gables topped with tiny whipped-cream swirls; smooth caramel-wafer tree pillars accented with pastel mint and baby-blue trim.
- 4 Empty Interior Floors (strictly keep all rooms EMPTY and uncluttered):
  * 4F Attic (top, y 34.5%-44.8%): Centered scalloped arch window looking out onto fluffy sunlit clouds, pastel buttercream sloped ceiling beams with tiny macaron-colored fairy lights, pastel wood railing on the right for the stair opening, clean light vanilla-wood floor.
  * 3F Resting Floor (y 44.8%-58.8%): Large left-side window opening onto floating marshmallow clouds and a faint pastel rainbow, soft strawberry-milk cream walls, clean light biscuit-wood floor, pastel wood stairs on the RIGHT going up to 4F.
  * 2F Play Floor (y 58.8%-72.5%): Twin sunny scalloped windows (left and right-center) framed by pastel candy garlands, soft mint-and-buttercream wainscoting, clean light vanilla-wood floor, pastel wood stairs on the LEFT going up to 3F.
  * 1F Living Floor (bottom, y 72.5%-86.2%): Cute frosting-trimmed arched doorway on the left edge, centered window looking out at fluffy pink-tinted clouds, warm vanilla-cream walls, clean light honey-biscuit floor, pastel wood stairs on the RIGHT going up to 2F.
- Ground Base (bottom 14%): A soft, billowing sea of fluffy cream-white and blush-pink marshmallow clouds cradling the base of the treehouse, dotted with tiny pastel sugar-star sparkles.

Strict Technical Requirements:
- Aspect ratio 9:16 vertical.
- COMPLETELY EMPTY ROOMS: NO cats, NO animals, NO people, NO furniture (no cakes on the floor, no tables, no chairs, no rugs, no beds, or clutter).
- NO text, NO numbers, NO UI icons, NO frames, NO watermarks.
```

#### 5.2 配套 1F–4F 单层室内图（16:10，参考图：`room-1f~4f.jpg` + 上方全景图）

- **通用风格替换词（Style Tokens）**：`Cloud Patisserie Macaron interior, soft buttercream and strawberry-milk pastel watercolor walls with subtle scalloped cream molding, pale vanilla-biscuit perspective wooden floorboards, dainty pastel macaron-pink, baby-blue, and pistachio-mint fairy lights along the upper beam, sunlit scalloped windows overlooking billowing cotton-candy clouds and a pastel sky`
- **完整模板 Prompt（按楼层替换 `{FLOOR_SPEC}`）**：

```text
Keep the EXACT front-facing gentle one-point perspective, wall-to-floor baseboard line height, wooden floor trapezoid proportions, side tree-trunk pillars, window placement, and staircase position from the attached room reference image.

Repaint this room in the "Cloud Patisserie Macaron Treehouse" watercolor storybook style matching the attached panoramic treehouse:
- Art Style: Cozy Japanese pastel storybook watercolor, thin warm rose-cocoa linework (NO thick black outlines), airy whipped-cream lightness, harmonious macaron palette (buttercream, strawberry milk pink, pistachio mint, sea-salt blue).
- Materials & Palette: Soft warm vanilla-cream and blush-pastel upper walls, pale pastel scalloped wood wainscoting, clean light honey-biscuit perspective wooden floorboards occupying the bottom ~24-28% below the baseboard, cute pastel macaron-colored bunting and tiny glowing fairy lights draped along the upper ceiling beam.
- Floor-Specific Layout ({FLOOR_SPEC}):
  * [For 1F room-1f.jpg]: Baseboard at ~71.5% height; centered scalloped window looking out at soft pink-and-cream marshmallow clouds; cute frosting-trimmed arched doorway on the far left; pastel vanilla-wood staircase going up on the far right.
  * [For 2F room-2f.jpg]: Baseboard at ~72.2% height; two sunny scalloped windows (left-center and right-center) revealing drifting cotton-candy clouds and pastel blue sky; pastel vanilla-wood staircase going up on the far left; warm wafer-wood pillar on the far right.
  * [For 3F room-3f.jpg]: Baseboard at ~76.2% height; large cozy arched window on the left-center opening onto sunlit cloud puffs and a delicate pastel rainbow arc; warm wafer-wood pillar on the far left; pastel vanilla-wood staircase going up on the far right.
  * [For 4F room-4f.jpg]: Baseboard at ~71.5% height; sweet slanted patisserie attic beams with strawberry-cream scallop trim and pastel fairy lights, large centered cat-ear arched lookout window framing glowing marshmallow cloudscape; pastel wood stair guardrail opening on the far right.

Strict Technical Requirements:
- Aspect ratio 16:10 horizontal.
- COMPLETELY EMPTY ROOM: NO cats, NO furniture, NO rugs, NO cakes or props on the floor, NO text, NO watermark.
```

---

## 三、生图验收清单与接入方式

生成新风格图后，按以下 4 项快速验收再交给开发接入：

1. **全景叠图校核**：将新 `9:16` 图缩放到 `720 × 1280` 后与 `public/cats/cat-house-4f-bg.jpg` 50% 透明度叠放，确认 4 层地板线接近 `83.6% / 70.2% / 56.6% / 43.2%`，楼梯严格为「右 → 左 → 右」。
2. **单层地脚线校核**：将 `16:10` 室内图缩放到 `1152 × 720`，确认墙脚踢脚线位于 `71.5% ~ 76.2%` 之间，底部木地板干净无家具无猫咪。
3. **无杂物与画风一致**：房间内零猫咪、零家具、零文字水印；线条偏暖棕/玫瑰棕水彩细线，避免纯黑硬边。
4. **体积与分包建议**：每套新猫树主题（1 张 `720×1280` 全景 + 4 张 `1152×720` 单层 JPG，quality 82–86）总计约 `350–450 KB`，后续可直接按主题目录放至远端 CDN（`cats/themes/<themeId>/...`）或按需分包，不影响抖音 `4 MB` 主包红线。
