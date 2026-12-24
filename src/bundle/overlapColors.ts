const OVERLAP_PALETTE = [
  "#4fb3a8", // 1 bundle (unique)
  "#f4a3b5", // 2 bundles
  "#e26d91", // 3 bundles
  "#c23b6e", // 4 bundles
  "#7a1c47", // 5+ bundles
] as const;

export function getOverlapColor(bundleCount: number): string {
  if (bundleCount <= 1) return OVERLAP_PALETTE[0];
  const idx = Math.min(bundleCount - 1, OVERLAP_PALETTE.length - 1);
  return OVERLAP_PALETTE[idx];
}

export function getOverlapTextColor(bundleCount: number): string {
  return bundleCount >= 4 ? "#ffffff" : "#111111";
}

export const OVERLAP_LEGEND = [
  { count: 1, label: "Unique (1 bundle)", color: OVERLAP_PALETTE[0] },
  { count: 2, label: "2 bundles", color: OVERLAP_PALETTE[1] },
  { count: 3, label: "3 bundles", color: OVERLAP_PALETTE[2] },
  { count: 4, label: "4 bundles", color: OVERLAP_PALETTE[3] },
  { count: 5, label: "5+ bundles", color: OVERLAP_PALETTE[4] },
] as const;

const HEX_HASH_RE = /([a-f0-9]{20,})/gi;
const MAP_SUFFIX_RE = /\.(?:source)?map$/i;

/**
 * Shorten long hex content hashes and strip `.map` suffixes for display labels
 * while keeping exact keys intact for lookups.
 */
export function formatBundleName(name: string): string {
  return name
    .replace(MAP_SUFFIX_RE, "")
    .replace(HEX_HASH_RE, (hash) => `${hash.slice(0, 7)}…`);
}
