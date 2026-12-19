import towns from "../data/car-free-towns.json";

function normalize(str: string) {
  return str
    .normalize("NFKC")
    .replace(/\s/g, "")
    .replace(/^(長野県)?松本市/, "")
    .replace(/^大字/, "")
    .replace(/([一二三四五六七八九])丁目/g, (_, n: string) =>
      String("一二三四五六七八九".indexOf(n) + 1),
    );
}
export const townName = (t: (typeof towns)[number]) => t.town + t.koaza;

// 「大字中山」より「中山台」を優先するため、比較と並べ替えに同じキーを使う。
const index = towns
  .map((town) => ({ town, key: normalize(townName(town)) }))
  .sort((a, b) => b.key.length - a.key.length);

export function findTown(address: string) {
  const value = normalize(address);
  return index.find(({ key }) => value.startsWith(key))?.town;
}
