import { GameApp } from './game/gameApp'
import { createPlatformAdapter } from './platform/adapter'

// 两端使用相同入口，所有宿主能力均由适配器注入。
new GameApp(createPlatformAdapter())
