import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const dir = new URL('../dist-tt/', import.meta.url)
await mkdir(dir, { recursive: true })

const srcPuzzles = new URL('../public/puzzles/', import.meta.url)
const puzzleFiles = (await readdir(srcPuzzles)).filter(f => /^level-\d+\.jpg$/.test(f)).sort()
const outfitsSrc = new URL('../public/cats/outfits/', import.meta.url)

const shortHash = async fileUrl => createHash('sha256').update(await readFile(fileUrl)).digest('hex').slice(0, 8)

async function collectFiles(dirUrl, prefix) {
  const entries = await readdir(dirUrl, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const rel = `${prefix}/${entry.name}`
    const url = new URL(encodeURIComponent(entry.name) + (entry.isDirectory() ? '/' : ''), dirUrl)
    if (entry.isDirectory()) {
      files.push(...await collectFiles(url, rel))
    } else if (entry.isFile()) {
      files.push({ key: rel, url })
    }
  }
  return files
}

let hasOutfits = false
try {
  await access(outfitsSrc)
  hasOutfits = true
} catch { /* 尚未生成远端皮肤时安全跳过。 */ }

// 生成/增量刷新 CDN 专属 3× 精准卡图（405×720 标准 4:2:0，约 45–55 KB/张，仅输出至 dist-cdn/cards/，零占用 dist-tt 包体）。
const cardScriptPath = fileURLToPath(new URL('./gen-cdn-cards.py', import.meta.url))
const cdnCardsDir = new URL('../dist-cdn/cards/', import.meta.url)
try {
  execFileSync('uv', ['run', '--with', 'pillow', 'python', cardScriptPath], { stdio: 'inherit' })
} catch {
  try {
    execFileSync('python3', [cardScriptPath], { stdio: 'inherit' })
  } catch { /* 无 Python 环境时沿用已有 dist-cdn/cards/ 产物。 */ }
}

// 构建期为远端 CDN 图片计算内容 SHA-256 前 8 位短哈希，运行时自动拼接 ?v=<hash> 规避 immutable 旧图强缓存。
const cdnHashEntries = []
for (const file of puzzleFiles) {
  const id = Number(/^level-(\d+)\.jpg$/.exec(file)[1])
  if (id > 10) {
    cdnHashEntries.push([`puzzles/${file}`, await shortHash(new URL(file, srcPuzzles))])
    try {
      const cardUrl = new URL(file, cdnCardsDir)
      await access(cardUrl)
      cdnHashEntries.push([`cards/${file}`, await shortHash(cardUrl)])
    } catch { /* 缺少对应卡图时跳过，运行时仍可安全直连原 URL。 */ }
  }
}
if (hasOutfits) {
  for (const { key, url } of await collectFiles(outfitsSrc, 'cats/outfits')) {
    cdnHashEntries.push([key, await shortHash(url)])
  }
}
cdnHashEntries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
const cdnAssetHashes = Object.fromEntries(cdnHashEntries)

// 同步导出远端热更关卡清单 dist-cdn/levels-manifest.json（同时写入 public/levels-manifest.json 供 Web 端联调，不占 dist-tt 主包）。
{
  const bundled = await build({
    entryPoints: ['src/data/levels.ts'],
    bundle: true,
    write: false,
    format: 'cjs',
    target: 'es2020'
  })
  const mod = { exports: {} }
  new Function('exports', 'module', bundled.outputFiles[0].text)(mod.exports, mod)
  const puzzleAndCardHashes = Object.fromEntries(
    cdnHashEntries.filter(([k]) => k.startsWith('puzzles/') || k.startsWith('cards/'))
  )
  const manifest = mod.exports.exportLocalLevelsManifest(puzzleAndCardHashes)
  const manifestJson = JSON.stringify(manifest) + '\n'
  const cdnRoot = new URL('../dist-cdn/', import.meta.url)
  await mkdir(cdnRoot, { recursive: true })
  await writeFile(new URL('levels-manifest.json', cdnRoot), manifestJson)
  await writeFile(new URL('../public/levels-manifest.json', import.meta.url), manifestJson)
}

// 入口内自行探测宿主，IIFE 可由小游戏直接执行。
await build({
  entryPoints: ['src/main.ts'], outfile: 'dist-tt/game.js', format: 'iife',
  // 构建时替换常量，抖音运行时无需 Node 环境变量。
  define: {
    __TT_AD_UNIT_ID__: JSON.stringify(process.env.TT_AD_UNIT_ID ?? '4mu9a9cbnta264keg8'),
    __TT_CDN_BASE_URL__: JSON.stringify(process.env.TT_CDN_BASE_URL ?? 'https://cdn.louis2ufei.com/pinhaomao'),
    __TT_CDN_ASSET_HASHES__: JSON.stringify(cdnAssetHashes)
  },
  target: 'es2020', bundle: true, minify: true, legalComments: 'none'
})

// 主包仅保留第 1–10 关 1080×1920 超清拼图原画（<= 2.10MB，主包总计 <= 3.85MB < 4MB），保证首屏秒开与弱网可玩；
// 第 11 关起使用的 1080×1920 原生超清原画全部导出到 dist-cdn/puzzles/ 直走 HTTP/2 CDN，彻底移除缩略图分包，抖音总包极致瘦身。
await rm(new URL('puzzles/', dir), { recursive: true, force: true })
await rm(new URL('subpackages/', dir), { recursive: true, force: true })
await mkdir(new URL('puzzles/', dir), { recursive: true })

const cdnPuzzlesDir = new URL('../dist-cdn/puzzles/', import.meta.url)
await rm(cdnPuzzlesDir, { recursive: true, force: true })
await mkdir(cdnPuzzlesDir, { recursive: true })

const subpackages = []
for (const file of puzzleFiles) {
  const id = Number(/^level-(\d+)\.jpg$/.exec(file)[1])
  if (id <= 10) {
    await cp(new URL(file, srcPuzzles), new URL(`puzzles/${file}`, dir))
  } else {
    await cp(new URL(file, srcPuzzles), new URL(file, cdnPuzzlesDir))
  }
}

await rm(new URL('audio/', dir), { recursive: true, force: true })
await cp(new URL('../public/audio/', import.meta.url), new URL('audio/', dir), { recursive: true })
await rm(new URL('ui/', dir), { recursive: true, force: true })
await cp(new URL('../public/ui/', import.meta.url), new URL('ui/', dir), { recursive: true })
await rm(new URL('cats/', dir), { recursive: true, force: true })
await mkdir(new URL('cats/', dir), { recursive: true })
// 主包保留猫咪与吊篮小图。全景底图和室内家具按需加载，给主包留出空间。
for (const file of ['orange.png', 'ragdoll.png', 'calico.png', 'tuxedo.png', 'siamese.png', 'silver.png', 'cat-basket.png', 'cat-basket-front.png']) {
  await cp(new URL(`../public/cats/${file}`, import.meta.url), new URL(`cats/${file}`, dir))
}
// 草莓披风动画按需独立分包，保留六个品种的原分辨率，猫窝常用资源可一次下载。
const catAssets = new URL('../public/cats/sub/', import.meta.url)
// 固定 45° 猫屋分包：带齐 1F–4F 空房盒景、同光源分层家具、全景家具与猫咪动作图集。
const catFiles = (await readdir(catAssets)).filter(file => !file.startsWith('.'))
for (const name of ['cathome', 'catoutfits']) {
  const root = 'subpackages/' + name
  const target = new URL(root + '/', dir)
  await mkdir(target, { recursive: true })
  await writeFile(new URL('game.js', target), '// ' + name + ' subpackage\n')
  if (name === 'cathome') {
    // Web 沿用原素材路径，抖音由 ttAdapter 映射到本地分包，不重复打包大图。
    await cp(new URL('../public/cats/cat-house-4f-bg.jpg', import.meta.url), new URL('cat-house-4f-bg.jpg', target))
  }
  for (const file of catFiles) {
    if (file.endsWith('-outfit-strawberry.png') === (name === 'catoutfits')) {
      await cp(new URL(file, catAssets), new URL(file, target))
    }
  }
  subpackages.push({ name, root })
}
// 远端换装皮肤单独导出到 dist-cdn/cats/outfits/（绝不塞入 dist-tt，严守 20MB 抖音总包红线）。
const cdnOutfitsDir = new URL('../dist-cdn/cats/outfits/', import.meta.url)
await rm(cdnOutfitsDir, { recursive: true, force: true })
if (hasOutfits) {
  await mkdir(cdnOutfitsDir, { recursive: true })
  await cp(outfitsSrc, cdnOutfitsDir, { recursive: true })
}

const json = (name, value) => writeFile(new URL(name, dir), JSON.stringify(value, null, 2) + '\n')
await json('game.json', { deviceOrientation: 'portrait', showStatusBar: false, subpackages })
await json('project.config.json', {
  projectname: '拼好猫', compileType: 'game', miniprogramRoot: './',
  setting: { es6: true, minified: true }, appid: process.env.TT_APP_ID || 'tt95a6e31b0bd71b4c02'
})

// 硬门禁：严守抖音主包与每个分包均 < 4,000,000 B（4 MB 十进制红线），避免真机预览或提审拒载。
async function dirBytes(dirUrl, excludeName) {
  let total = 0
  for (const entry of await readdir(dirUrl, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === excludeName) continue
    const child = new URL(encodeURIComponent(entry.name) + (entry.isDirectory() ? '/' : ''), dirUrl)
    total += entry.isDirectory() ? await dirBytes(child) : (await stat(child)).size
  }
  return total
}
const MAX_PACK_BYTES = 3_950_000
const mainBytes = await dirBytes(dir, 'subpackages')
console.log(`[build-tt] main: ${(mainBytes / 1048576).toFixed(3)} MiB (${mainBytes.toLocaleString()} B)`)
if (mainBytes >= MAX_PACK_BYTES) {
  throw new Error(`抖音主包超限：${mainBytes} B >= ${MAX_PACK_BYTES} B`)
}
for (const sp of subpackages) {
  const spBytes = await dirBytes(new URL(sp.root + '/', dir))
  console.log(`[build-tt] ${sp.name}: ${(spBytes / 1048576).toFixed(3)} MiB (${spBytes.toLocaleString()} B)`)
  if (spBytes >= MAX_PACK_BYTES) {
    throw new Error(`抖音分包 ${sp.name} 超限：${spBytes} B >= ${MAX_PACK_BYTES} B`)
  }
}
