/**
 * 2点間の測地線近似距離（Haversine公式, km）を返す。
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * 現在地からの距離バッジ文字列（1km未満は m、以上は km 小数1桁）を整形する。
 */
export function formatDistanceBadge(km: number): string {
  return km < 1
    ? `現在地から 約${Math.round(km * 1000)}m`
    : `現在地から 約${km.toFixed(1)}km`;
}
