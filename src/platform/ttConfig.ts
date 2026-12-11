// 广告位与远端换装 CDN 仅在小游戏构建时注入，浏览器与无配置开发包自动安全降级。
declare const __TT_AD_UNIT_ID__: string
declare const __TT_CDN_BASE_URL__: string
declare const __TT_CDN_ASSET_HASHES__: Record<string, string> | undefined
const DEFAULT_TT_CDN_BASE_URL = 'https://cdn.louis2ufei.com/pinhaomao'
export const ttConfig = {
  adUnitId: typeof __TT_AD_UNIT_ID__ === 'string' ? __TT_AD_UNIT_ID__.trim() : '',
  cdnBaseUrl: (typeof __TT_CDN_BASE_URL__ === 'string' ? __TT_CDN_BASE_URL__.trim() : DEFAULT_TT_CDN_BASE_URL).replace(/\/+$/, ''),
  cdnAssetHashes: typeof __TT_CDN_ASSET_HASHES__ === 'object' && __TT_CDN_ASSET_HASHES__ !== null ? __TT_CDN_ASSET_HASHES__ : {} as Record<string, string>,
  shareTitle: '我在《拼好猫》拼出了一只小猫，一起来玩吧！',
  videoTopics: ['拼好猫', '猫咪拼图', '抖音小游戏']
}
