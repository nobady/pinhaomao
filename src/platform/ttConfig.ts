// 抖音正式激励视频广告位与远端 CDN 配置（支持构建期环境变量覆盖，Web 浏览器端自动走 webAdapter）。
declare const __TT_AD_UNIT_ID__: string
declare const __TT_CDN_BASE_URL__: string
declare const __TT_CDN_ASSET_HASHES__: Record<string, string> | undefined
export const DEFAULT_TT_AD_UNIT_ID = '4mu9a9cbnta264keg8'
const DEFAULT_TT_CDN_BASE_URL = 'https://cdn.louis2ufei.com/pinhaomao'
export const ttConfig = {
  adUnitId: (typeof __TT_AD_UNIT_ID__ === 'string' ? __TT_AD_UNIT_ID__ : DEFAULT_TT_AD_UNIT_ID).trim(),
  cdnBaseUrl: (typeof __TT_CDN_BASE_URL__ === 'string' ? __TT_CDN_BASE_URL__.trim() : DEFAULT_TT_CDN_BASE_URL).replace(/\/+$/, ''),
  cdnAssetHashes: typeof __TT_CDN_ASSET_HASHES__ === 'object' && __TT_CDN_ASSET_HASHES__ !== null ? __TT_CDN_ASSET_HASHES__ : {} as Record<string, string>,
  shareTitle: '我在《拼好猫》拼出了一只小猫，一起来玩吧！',
  videoTopics: ['拼好猫', '猫咪拼图', '抖音小游戏']
}
