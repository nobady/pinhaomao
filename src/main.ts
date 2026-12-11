import { newSave, saveKey } from './core/storage'
import { GameApp } from './game/gameApp'
import { createPlatformAdapter } from './platform/adapter'

// 两端使用相同入口，所有宿主能力均由适配器注入。
const platform = createPlatformAdapter()
// TODO(上线前移除): 测试阶段临时保底 100,000 小鱼干，方便体验猫窝装扮与全道具购买。
const TEST_MIN_COINS = 100000
try {
  const raw = platform.read(saveKey)
  const parsed = raw ? JSON.parse(raw) : newSave()
  if (parsed && typeof parsed === 'object' && (!Number.isSafeInteger(parsed.coins) || parsed.coins < TEST_MIN_COINS)) {
    parsed.coins = TEST_MIN_COINS
    platform.write(saveKey, JSON.stringify(parsed))
  }
} catch { /* ignore storage parse error */ }
new GameApp(platform)
