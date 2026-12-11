import { access, cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'

const dir = new URL('../dist-tt/', import.meta.url)
await mkdir(dir, { recursive: true })
// 入口内自行探测宿主，IIFE 可由小游戏直接执行。
await build({
  entryPoints: ['src/main.ts'], outfile: 'dist-tt/game.js', format: 'iife',
  // 构建时替换常量，抖音运行时无需 Node 环境变量。
  define: {
    __TT_AD_UNIT_ID__: JSON.stringify(process.env.TT_AD_UNIT_ID || ''),
    __TT_CDN_BASE_URL__: JSON.stringify(process.env.TT_CDN_BASE_URL ?? 'https://louis2ufei.com/pinhaomao')
  },
  target: 'es2020', bundle: true, minify: true, legalComments: 'none'
})

// 主包仅放第 1–10 关 810×1440 高清图（~1.8MB，主包总计 <3.5MB），第 11–139 关按每 10 关拆入 13 个抖音分包（单包均 <2.0MB，总包 <28MB），
// 既严守抖音 4MB 主包与 30MB 总包红线，又让全部 139 关插画在 3× 视网膜屏上保持高清锐利不发糊。
await rm(new URL('puzzles/', dir), { recursive: true, force: true })
await rm(new URL('subpackages/', dir), { recursive: true, force: true })
await mkdir(new URL('puzzles/', dir), { recursive: true })

const srcPuzzles = new URL('../public/puzzles/', import.meta.url)
const subpackages = []
const totalLevels = 139

for (let id = 1; id <= 10; id++) {
  const file = `level-${String(id).padStart(2, '0')}.jpg`
  await cp(new URL(file, srcPuzzles), new URL(`puzzles/${file}`, dir))
}

const totalPacks = Math.ceil(totalLevels / 10)
for (let pack = 2; pack <= totalPacks; pack++) {
  const name = `puzzles${pack}`
  const root = `subpackages/${name}`
  const packDir = new URL(`${root}/`, dir)
  await mkdir(packDir, { recursive: true })
  await writeFile(new URL('game.js', packDir), `// ${name} subpackage\n`)
  const start = (pack - 1) * 10 + 1
  const end = Math.min(totalLevels, pack * 10)
  for (let id = start; id <= end; id++) {
    const file = `level-${String(id).padStart(2, '0')}.jpg`
    await cp(new URL(file, srcPuzzles), new URL(file, packDir))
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
