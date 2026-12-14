import { newSave, saveKey } from './core/storage'
import { GameApp } from './game/gameApp'
import { createPlatformAdapter } from './platform/adapter'

// 两端使用相同入口，所有宿主能力均由适配器注入。
const platform = createPlatformAdapter()
// TODO(上线前移除): 测试阶段临时保底 100,000 小鱼干，并一次性将已有存档中的猫咪重置为未领养状态。
const TEST_MIN_COINS = 100000
const TEST_RESET_CATS_KEY = 'pinhaomao.test.resetCats.v1'
const TEST_RESET_CATS_TOKEN = '20261213-unadopt-all-v1'
try {
  const raw = platform.read(saveKey)
  const parsed = raw ? JSON.parse(raw) : newSave()
  if (parsed && typeof parsed === 'object') {
    let dirty = false
    if (!Number.isSafeInteger(parsed.coins) || parsed.coins < TEST_MIN_COINS) {
      parsed.coins = TEST_MIN_COINS
      dirty = true
    }
    if (platform.read(TEST_RESET_CATS_KEY) !== TEST_RESET_CATS_TOKEN) {
      parsed.cats = []
      delete parsed.selectedCatId
      dirty = true
      platform.write(TEST_RESET_CATS_KEY, TEST_RESET_CATS_TOKEN)
    }
    if (dirty) platform.write(saveKey, JSON.stringify(parsed))
  }
} catch { /* ignore storage parse error */ }
new GameApp(platform)
