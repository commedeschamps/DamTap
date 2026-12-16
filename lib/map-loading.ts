import type { Map, ErrorEvent } from "maplibre-gl";

/** Observe initial loading and later recovery; idle alone can include failed tiles. */
export function observeMapLoading(
  map: Map,
  onReady: () => void,
  onError: () => void,
) {
  const failedTiles = new Set<{ state?: string }>();
  const error = (event: ErrorEvent) => {
    // Tile errors carry this extra payload in MapLibre's source events.
    const tile = (event as ErrorEvent & { tile?: { state?: string } }).tile;
    if (tile) failedTiles.add(tile);
    onError();
  };
  const ready = () => {
    if (!map.isStyleLoaded() || !map.areTilesLoaded()) return;
    for (const tile of failedTiles) {
      if (tile.state === "errored") return;
    }
    failedTiles.clear();
    onReady();
  };
  map.on("load", ready);
  map.on("idle", ready);
  map.on("error", error);
  return () => {
    map.off("load", ready);
    map.off("idle", ready);
    map.off("error", error);
  };
}
