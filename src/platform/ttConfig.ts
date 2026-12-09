// 广告位仅在小游戏构建时注入，浏览器与无广告位的开发包可直接模拟观看。
declare const __TT_AD_UNIT_ID__: string
export const ttConfig = {
  adUnitId: typeof __TT_AD_UNIT_ID__ === 'string' ? __TT_AD_UNIT_ID__.trim() : '',
  shareTitle: '我在《拼好猫》拼出了一只小猫，一起来玩吧！',
  videoTopics: ['拼好猫', '猫咪拼图', '抖音小游戏']
}
