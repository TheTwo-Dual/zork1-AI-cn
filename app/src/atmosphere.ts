const ATMOSPHERE: Record<string, string> = {
  '白房子西侧': '木板门在风里发出干涩的轻响，邮箱的铁皮边缘已经起了锈。',
  '白房子北侧': '窗板把屋里的光挡得严严实实，只有风从木板缝里穿过。',
  '白房子南侧': '屋影落在草地上，南边的小路安静得有些过分。',
  '屋后': '厨房的窗透出一点暖光，门缝里飘来旧木头的气味。',
  '森林': '枝叶在头顶合拢，脚步声被厚厚的落叶吞掉。',
  '森林小径': '小径在树干之间蜿蜒，远处偶尔传来一声鸟鸣。',
  '树上': '风从枝桠间穿过，鸟巢就在伸手可及的地方。',
  '林间空地': '空地中央的草丛被踩出一条浅浅的痕迹。',
  '客厅': '壁炉里的灰早已冷透，奖杯柜在昏暗中泛着微光。',
  '厨房': '灶台冰冷，窗外的光落在剥落的墙纸上。',
  '阁楼': '屋梁低矮，灰尘在从缝隙漏下的光柱里缓慢浮动。',
  '地窖': '石壁渗着凉意，远处传来看不见的水声。',
  '石冢': '石堆沉默地立在荒野里，入口像一道黑色的伤口。',
  '巨魔房间': '空气里有铁锈和霉味，石壁被什么东西抓出深深的痕。',
};

const cache = new Map<string, string>();

export function atmosphereFor(room: string): string {
  if (!room) return '';
  const cached = cache.get(room);
  if (cached !== undefined) return cached;
  const text =
    ATMOSPHERE[room] ?? '光线在此处安静下来，远处传来石头与水的回声。';
  cache.set(room, text);
  return text;
}
