# 《拼好猫》猫窝道具水彩图集 · Gemini 生成提示词

> **核查结论（先省 80% 返工时间）**：
> - **房间家具/装饰品（47 件）**：`public/cats/sub/furniture-atlas-1~6.png` 已经是高精度透明手绘水彩图集，笔触和色调与新猫耳树屋及 1F–4F 背景完全匹配，**不需要重新生成**。
> - **猫咪穿搭（16 件）**：`public/cats/sub/wearables-1/2/side.png` + 30 套完整穿搭精灵图也已经是精美水彩手绘，**不需要重新生成**。
> - **强烈建议重做的部分（共 34 件）**：目前 **16 种猫咪零食**、**16 种逗猫玩具** 以及 **2 款墙纸缩略图** 还是代码绘制的扁平几何矢量图，打开「互动」面板时和手绘家具/穿搭有明显画风落差。只需生成下面 **4 张 `3×3` 九宫格水彩图集**，即可让整个猫窝实现 **100% 全水彩手绘统一**！

---

## 生成前统一说明（必读）

1. **画面比例**：全部选 **`1:1` 正方形**（方便程序精准切分成 `3×3` 每格 `180×180` 透明图集）。
2. **参考图（强烈建议）**：在 Gemini 中附上传入 `public/cats/sub/furniture-atlas.png`（或 `public/cats/sub/wearables-1.png`）作为风格参考图，能锁定和现有家具/穿搭完全一致的“暖玫瑰棕细线 + 柔和水彩质感”。
3. **抠图友好铁律**：提示词中已严格要求 **纯白底（`#FFFFFF`）、不画网格分割线、不画地面阴影、物品互不触碰、无任何文字/编号/水印**，生成后发给我即可一键无损透明抠图并接入游戏。

---

## 图集 1：猫咪零食（上）— `snacks-atlas-1.png`（1:1，3×3 九宫格）

**格子对照**：
| 行\列 | 第 1 列 | 第 2 列 | 第 3 列 |
| :--- | :--- | :--- | :--- |
| **第 1 行** | 猫条 | 小鱼干零食 | 冻干 |
| **第 2 行** | 三文鱼罐头 | 金枪鱼慕斯 | 羊奶布丁 |
| **第 3 行** | 鲜虾肉泥 | 舒芙蕾猫饼 | 猫草饼干 |

**Gemini 提示词（直接复制）**：
```text
2D cozy Japanese storybook watercolor game asset sprite sheet on a PURE SOLID WHITE (#FFFFFF) background, 1:1 square aspect ratio.
Arrange exactly 9 adorable cat snack icons in a clean, evenly spaced 3x3 grid (3 rows, 3 columns), each item centered inside its invisible cell with generous white margin around every item so nothing overlaps or touches.

Art Style (match the attached watercolor reference):
- Soft hand-painted pastel storybook watercolor texture, delicate thin warm rose-brown linework (NO thick black outlines), warm appetizing cream, blush pink, honey gold, and soft mint palette, cute rounded cozy proportions, clean isolated sticker-ready objects.

Exact 9 items by grid position:
- Top-left (Row 1, Col 1): Cute peach-pink squeeze cat treat tube ("Churu" style) slightly opened at top showing a dab of creamy puree, with a tiny fish print on the wrapper.
- Top-center (Row 1, Col 2): Three crispy golden-brown dried mini anchovy fish snacks tied/grouped neatly together with a tiny cute sparkle.
- Top-right (Row 1, Col 3): A small neat pile of 4 plump golden-cream freeze-dried meat cubes with airy crispy watercolor texture.
- Middle-left (Row 2, Col 1): An open cute pastel-coral round salmon cat food tin with curled pull-tab lid, showing tender pink salmon flakes inside and a tiny salmon icon on the label.
- Middle-center (Row 2, Col 2): A dainty pastel cream ceramic mini bowl filled with fluffy swirled pink-beige tuna mousse topped with a tiny mint leaf.
- Middle-right (Row 2, Col 3): A wobbly creamy-white goat milk pudding cup with glossy honey caramel glaze on top, served on a tiny pastel saucer.
- Bottom-left (Row 3, Col 1): A cute pastel shell-shaped dish holding creamy pink shrimp puree topped with one plump curled cooked pink shrimp.
- Bottom-center (Row 3, Col 2): A fluffy golden-cream Japanese soufflé pancake shaped like a cute cat head with tiny ears and a pat of melting butter on top.
- Bottom-right (Row 3, Col 3): Three cute cat-paw-shaped crispy green catgrass biscuits with delicate toasted edges and tiny herb flecks.

Strict Technical Requirements:
- PURE FLAT WHITE (#FFFFFF) background ONLY.
- NO grid lines, NO boxes, NO frames, NO drop shadows on the background, NO text, NO numbers, NO labels, NO cats, NO watermark.
```

---

## 图集 2：猫咪零食（下）+ 2 款墙纸卷 — `snacks-atlas-2.png`（1:1，3×3 九宫格）

**格子对照**：
| 行\列 | 第 1 列 | 第 2 列 | 第 3 列 |
| :--- | :--- | :--- | :--- |
| **第 1 行** | 鸡肉肉松 | 蛋黄脆球 | 奶酪小方 |
| **第 2 行** | 木天蓼果 | 草莓酸奶杯 | 鲜炖鸡汤 |
| **第 3 行** | 猫薄荷糖 | 樱花墙纸（卷轴） | 星空墙纸（卷轴） |

**Gemini 提示词（直接复制）**：
```text
2D cozy Japanese storybook watercolor game asset sprite sheet on a PURE SOLID WHITE (#FFFFFF) background, 1:1 square aspect ratio.
Arrange exactly 9 adorable cat treat & wallpaper icons in a clean, evenly spaced 3x3 grid (3 rows, 3 columns), each item centered inside its invisible cell with generous white margin around every item so nothing overlaps or touches.

Art Style (match the attached watercolor reference):
- Soft hand-painted pastel storybook watercolor texture, delicate thin warm rose-brown linework (NO thick black outlines), warm appetizing cream, blush pink, honey gold, pastel lavender, and soft mint palette, cute rounded cozy proportions, clean isolated objects.

Exact 9 items by grid position:
- Top-left (Row 1, Col 1): A tiny pastel ceramic dish heaped with fluffy golden-tan shredded chicken floss, soft airy texture.
- Top-center (Row 1, Col 2): A cute little cluster of 3 round golden-yellow crispy freeze-dried egg yolk balls with delicate crumbly highlights.
- Top-right (Row 1, Col 3): A neat stack of 3 creamy pastel-yellow Swiss cheese cubes with tiny cute holes and soft buttery shine.
- Middle-left (Row 2, Col 1): Two cute warm-amber silvervine (matatabi) fruits attached to a tiny twig with two fresh soft-green leaves.
- Middle-center (Row 2, Col 2): A cute clear glass cup of swirled blush-pink strawberry yogurt topped with a fresh halved strawberry and cream swirl.
- Middle-right (Row 2, Col 3): A cozy pastel stoneware soup bowl filled with warm golden chicken broth, gentle curly steam wisps rising above.
- Bottom-left (Row 3, Col 1): A cute mint-green round catnip candy lollipop / cat-face sugar drop wrapped with translucent pastel cellophane twists.
- Bottom-center (Row 3, Col 2): A neatly rolled wallpaper scroll partially unrolled, showing soft pastel blush-pink sakura cherry blossom pattern tied with a cream ribbon.
- Bottom-right (Row 3, Col 3): A neatly rolled wallpaper scroll partially unrolled, showing dreamy pastel lavender-blue starry night sky with tiny golden crescent moons and stars, tied with a soft gold ribbon.

Strict Technical Requirements:
- PURE FLAT WHITE (#FFFFFF) background ONLY.
- NO grid lines, NO boxes, NO frames, NO drop shadows on the background, NO text, NO numbers, NO labels, NO cats, NO watermark.
```

---

## 图集 3：逗猫玩具（上）— `toys-atlas-1.png`（1:1，3×3 九宫格）

**格子对照**：
| 行\列 | 第 1 列 | 第 2 列 | 第 3 列 |
| :--- | :--- | :--- | :--- |
| **第 1 行** | 毛线球 | 逗猫棒 | 激光笔 |
| **第 2 行** | 电动小老鼠 | 弹簧羽毛球 | 彩虹纸袋 |
| **第 3 行** | 铃铛滚球 | 会飞小蝴蝶 | 泡泡机 |

**Gemini 提示词（直接复制）**：
```text
2D cozy Japanese storybook watercolor game asset sprite sheet on a PURE SOLID WHITE (#FFFFFF) background, 1:1 square aspect ratio.
Arrange exactly 9 adorable cat toy icons in a clean, evenly spaced 3x3 grid (3 rows, 3 columns), each item centered inside its invisible cell with generous white margin around every item so nothing overlaps or touches.

Art Style (match the attached watercolor reference):
- Soft hand-painted pastel storybook watercolor texture, delicate thin warm rose-brown linework (NO thick black outlines), dreamy pastel blush pink, butter yellow, soft mint, sky blue, and lavender palette, cute cozy proportions, clean isolated objects.

Exact 9 items by grid position:
- Top-left (Row 1, Col 1): A plump cozy pastel strawberry-pink knitted yarn ball with a playful curling yarn tail.
- Top-center (Row 1, Col 2): A charming light-wood cat teaser wand with a dangling elastic string, tiny golden bell, and two soft pastel mint & peach feathers.
- Top-right (Row 1, Col 3): A cute pastel lavender-pink cat-paw-shaped mini laser pointer pen with a tiny glowing coral-red light dot near its tip.
- Middle-left (Row 2, Col 1): A cute rounded plush wind-up toy mouse in warm cream-gray fabric with pink ears, tiny gold wind-up key on its back, and curly tail.
- Middle-center (Row 2, Col 2): A wooden circular base with a bouncy coiled metal spring topped with a fluffy pastel peach & mint feather shuttlecock pom.
- Middle-right (Row 2, Col 3): A crinkly open kraft-cream paper play bag decorated with cute pastel rainbow stripes and tiny cat-ear cutouts along the rim.
- Bottom-left (Row 3, Col 1): A cute pastel sky-blue and cream hollow lattice rolling toy ball with a tiny shiny golden jingle bell visible inside.
- Bottom-center (Row 3, Col 2): A whimsical fluttery toy butterfly on a delicate thin wire, with dreamy pastel butter-yellow and sakura-pink watercolor wings.
- Bottom-right (Row 3, Col 3): An adorable pastel pink cat-shaped mini bubble blower wand/machine with 3 iridescent translucent pastel soap bubbles floating near its nozzle.

Strict Technical Requirements:
- PURE FLAT WHITE (#FFFFFF) background ONLY.
- NO grid lines, NO boxes, NO frames, NO drop shadows on the background, NO text, NO numbers, NO labels, NO real cats, NO watermark.
```

---

## 图集 4：逗猫玩具（下）— `toys-atlas-2.png`（1:1，3×3 九宫格）

**格子对照**（前 7 格为剩余 7 种逗猫玩具，最后 2 格为凑满九宫格对称用的可爱备用图标）：
| 行\列 | 第 1 列 | 第 2 列 | 第 3 列 |
| :--- | :--- | :--- | :--- |
| **第 1 行** | 猫薄荷鱼 | 不倒翁鼠 | 摇摆弹簧棒 |
| **第 2 行** | 响纸小团 | 木质转盘球 | 软萌绒球串 |
| **第 3 行** | 音乐八音盒 | （备用）蝴蝶结小鱼干礼盒 | （备用）星星猫爪魔法棒 |

**Gemini 提示词（直接复制）**：
```text
2D cozy Japanese storybook watercolor game asset sprite sheet on a PURE SOLID WHITE (#FFFFFF) background, 1:1 square aspect ratio.
Arrange exactly 9 adorable cat toy icons in a clean, evenly spaced 3x3 grid (3 rows, 3 columns), each item centered inside its invisible cell with generous white margin around every item so nothing overlaps or touches.

Art Style (match the attached watercolor reference):
- Soft hand-painted pastel storybook watercolor texture, delicate thin warm rose-brown linework (NO thick black outlines), dreamy pastel blush pink, honey wood, soft mint, cream, and lavender palette, cute cozy proportions, clean isolated objects.

Exact 9 items by grid position:
- Top-left (Row 1, Col 1): A chubby sewn fabric catnip plush kicker fish in soft mint-blue and cream stripes with stitched cute eyes and tiny embroidered scales.
- Top-center (Row 1, Col 2): A round pastel roly-poly tumbler mouse toy with a weighted blush-pink dome bottom, cream belly, round pink ears, and tiny plush tail.
- Top-right (Row 1, Col 3): A cute flexible arched spring teaser rod mounted on a small cat-paw wooden stand, dangling a fluffy pastel pink pom-pom ball.
- Middle-left (Row 2, Col 1): A playful crumpled pastel iridescent crinkle paper ball shimmering in soft pink, butter yellow, and baby blue folds.
- Middle-center (Row 2, Col 2): A cozy two-tier round natural light-wood cat ball-track turntable tower with 3 colorful pastel wooden balls resting inside the circular tracks.
- Middle-right (Row 2, Col 3): A charming hanging vertical string of 3 fluffy pastel plush pom-poms (blush pink, butter yellow, lavender) topped with a tiny wooden ring and small bell.
- Bottom-left (Row 3, Col 1): A whimsical vintage pastel cream-and-wood wind-up cat music box shaped like a tiny carousel/cube with a tiny golden crank key and two floating pastel music notes.
- Bottom-center (Row 3, Col 2): A cute pastel pink gift box tied with a cream satin bow and a tiny golden fish charm tag.
- Bottom-right (Row 3, Col 3): A cute pastel wooden star-and-cat-paw fairy wand toy with trailing blush-pink and mint silk ribbons.

Strict Technical Requirements:
- PURE FLAT WHITE (#FFFFFF) background ONLY.
- NO grid lines, NO boxes, NO frames, NO drop shadows on the background, NO text, NO numbers, NO labels, NO real cats, NO watermark.
```

---

## 生成完成后如何接入

将生成的 **4 张图**（`snacks-atlas-1`、`snacks-atlas-2`、`toys-atlas-1`、`toys-atlas-2`）直接发给我即可，我会自动完成：
1. 纯白背景智能透明抠图（保留完整细腻水彩柔边、零白边）；
2. 逐格居中裁切排布为标准 `540×540`（`180×180`/格）轻量化 PNG 图集，总包增量仅约 `200 KB`；
3. 接入 `src/render/catArt.ts`（互动抽屉缩略图）与 `src/render/catItemFx.ts`（喂食/逗猫演出道具）以及 `src/render/roomArt.ts`（两款墙纸卷轴缩略图）。
