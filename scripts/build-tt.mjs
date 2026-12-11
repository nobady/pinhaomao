import { access, cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'

const dir = new URL('../dist-tt/', import.meta.url)
await mkdir(dir, { recursive: true })
// 入口内自行探测宿主，IIFE 可由小游戏直接执行。
await build({
  entryPoints: ['src/main.ts'], outfile: 'dist-tt/game.js', format: 'iife',
  // 构建时替换常量，抖音运行时无需 Node 环境变量。
  define: {
    __TT_AD_UNIT_ID__: JSON.stringify(process.env.TT_AD_UNIT_ID || ''),
    __TT_CDN_BASE_URL__: JSON.stringify(process.env.TT_CDN_BASE_URL ?? 'https://cdn.louis2ufei.com/pinhaomao')
  },
  target: 'es2020', bundle: true, minify: true, legalComments: 'none'
})

// 主包仅保留第 1–10 关高清拼图原画（~1.75MB，主包总计 ~3.3MB < 4MB），保证首屏秒开与弱网可玩；
// 第 11 关及以上全部导出到 dist-cdn/puzzles/ 走远端 CDN，抖音小游戏总包压至 ~7MB（远低于 20MB 红线），后续无限扩关也不涨包体。
await rm(new URL('puzzles/', dir), { recursive: true, force: true })
await rm(new URL('subpackages/', dir), { recursive: true, force: true })
await mkdir(new URL('puzzles/', dir), { recursive: true })

const srcPuzzles = new URL('../public/puzzles/', import.meta.url)
const cdnPuzzlesDir = new URL('../dist-cdn/puzzles/', import.meta.url)
await rm(cdnPuzzlesDir, { recursive: true, force: true })
await mkdir(cdnPuzzlesDir, { recursive: true })

const subpackages = []
const puzzleFiles = (await readdir(srcPuzzles)).filter(f => /^level-\d+\.jpg$/.test(f)).sort()
for (const file of puzzleFiles) {
  const id = Number(/^level-(\d+)\.jpg$/.exec(file)[1])
  if (id <= 10) {
    await cp(new URL(file, srcPuzzles), new URL(`puzzles/${file}`, dir))
  } else {
    await cp(new URL(file, srcPuzzles), new URL(file, cdnPuzzlesDir))
  }
}

// 第 11+ 关 360×640 清晰本地底图按每 65 关拆入独立分包 thumbs1/thumbs2（单包 < 3MB < 4MB），
// 既保证首页/图鉴 0ms 秒出，又让点进任意高关的首帧即清晰可读，随后无感升级为 CDN 810×1440 超清图。
const srcThumbs = new URL('../public/puzzles/thumbs/', import.meta.url)
const thumbFiles = (await readdir(srcThumbs)).filter(f => /^level-\d+\.jpg$/.test(f)).sort()
const thumbBuckets = new Map()
for (const file of thumbFiles) {
  const id = Number(/^level-(\d+)\.jpg$/.exec(file)[1])
  if (id <= 10) continue
  const pack = 'thumbs' + Math.ceil((id - 10) / 65)
  if (!thumbBuckets.has(pack)) thumbBuckets.set(pack, [])
  thumbBuckets.get(pack).push(file)
}
for (const [name, files] of [...thumbBuckets.entries()].sort()) {
  const root = `subpackages/${name}`
  const packDir = new URL(`${root}/`, dir)
  await mkdir(packDir, { recursive: true })
  await writeFile(new URL('game.js', packDir), `// ${name} subpackage\n`)
  for (const file of files) {
    await cp(new URL(file, srcThumbs), new URL(file, packDir))
  }
  subpackages.push({ name, root })
}

await rm(new URL('audio/', dir), { recursive: true, force: true })
await cp(new URL('../public/audio/', import.meta.url), new URL('audio/', dir), { recursive: true })
await rm(new URL('ui/', dir), { recursive: true, force: true })
await cp(new URL('../public/ui/', import.meta.url), new URL('ui/', dir), { recursive: true })
await rm(new URL('cats/', dir), { recursive: true, force: true })
await mkdir(new URL('cats/', dir), { recursive: true })
// 猫窝主包仅放 6 只猫咪精灵图与四层全景小屋底图；4 层宽幅室内图与家具图集拆入独立分包 cathome
for (const file of ['orange.png', 'ragdoll.png', 'calico.png', 'tuxedo.png', 'siamese.png', 'silver.png', 'cat-house-4f-bg.jpg']) {
  await cp(new URL(`../public/cats/${file}`, import.meta.url), new URL(`cats/${file}`, dir))
}
const catSubRoot = 'subpackages/cathome'
const catSubDir = new URL(`${catSubRoot}/`, dir)
await mkdir(catSubDir, { recursive: true })
await writeFile(new URL('game.js', catSubDir), '// cathome subpackage\n')
await cp(new URL('../public/cats/sub/', import.meta.url), catSubDir, { recursive: true })
subpackages.push({ name: 'cathome', root: catSubRoot })
// 远端换装皮肤单独导出到 dist-cdn/cats/outfits/（绝不塞入 dist-tt，严守 20MB 抖音总包红线）。
const outfitsSrc = new URL('../public/cats/outfits/', import.meta.url)
const cdnOutfitsDir = new URL('../dist-cdn/cats/outfits/', import.meta.url)
await rm(cdnOutfitsDir, { recursive: true, force: true })
try {
  await access(outfitsSrc)
  await mkdir(cdnOutfitsDir, { recursive: true })
  await cp(outfitsSrc, cdnOutfitsDir, { recursive: true })
} catch { /* 尚未生成远端皮肤时安全跳过。 */ }

const json = (name, value) => writeFile(new URL(name, dir), JSON.stringify(value, null, 2) + '\n')
await json('game.json', { deviceOrientation: 'portrait', showStatusBar: false, subpackages })
await json('project.config.json', {
  projectname: '拼好猫', compileType: 'game', miniprogramRoot: './',
  setting: { es6: true, minified: true }, appid: process.env.TT_APP_ID || 'tt95a6e31b0bd71b4c02'
})
