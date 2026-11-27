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

export function randomAlias(rand: (n: number) => number = (n) => Math.floor(Math.random() * n)): string {
  return COLORS[rand(COLORS.length)]! + ANIMALS[rand(ANIMALS.length)]!;
}
