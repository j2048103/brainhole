/** 匿名模式的隨機代號，例如「藍色狐狸」。 */
const COLORS = ['紅色', '橘色', '金色', '綠色', '青色', '藍色', '紫色', '粉紅', '銀色', '彩虹'];
const ANIMALS = [
  '狐狸',
  '貓頭鷹',
  '海豚',
  '熊貓',
  '企鵝',
  '松鼠',
  '刺蝟',
  '鯨魚',
  '水獺',
  '兔子',
  '梅花鹿',
  '浣熊',
];

const COLORS_EN = ['Red', 'Orange', 'Gold', 'Green', 'Cyan', 'Blue', 'Purple', 'Pink', 'Silver', 'Rainbow'];
const ANIMALS_EN = [
  'Fox',
  'Owl',
  'Dolphin',
  'Panda',
  'Penguin',
  'Squirrel',
  'Hedgehog',
  'Whale',
  'Otter',
  'Rabbit',
  'Deer',
  'Raccoon',
];

/** 學員選英文介面時給英文代號，例如 Blue Fox */
export function randomAlias(
  rand: (n: number) => number = (n) => Math.floor(Math.random() * n),
  lang: 'zh' | 'en' = 'zh',
): string {
  if (lang === 'en') return `${COLORS_EN[rand(COLORS_EN.length)]!} ${ANIMALS_EN[rand(ANIMALS_EN.length)]!}`;
  return COLORS[rand(COLORS.length)]! + ANIMALS[rand(ANIMALS.length)]!;
}
