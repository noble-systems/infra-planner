import type { Area, AreaPreset } from "../model/types";
import { AREA_PRESETS } from "../model/defaults";
import { darkOf } from "../library";
import { iconUrl } from "./assets";

// An icon for the panels. Icons with a dark-mode version swap with the colour scheme.
export function Icon({ k, size }: { k: string; size: number }) {
  const dark = darkOf(k);
  if (!dark) return <img src={iconUrl(k)} alt="" width={size} height={size} />;
  return (
    <span className="ico-pair" style={{ width: size, height: size }}>
      <img className="ico-l" src={iconUrl(k)} alt="" width={size} height={size} />
      <img className="ico-d" src={iconUrl(dark)} alt="" width={size} height={size} />
    </span>
  );
}

// A small picture of an area's border, with its icon in the corner. Pass an area to show
// its own colours, or just a preset.
export function AreaSwatch({ preset, area, size }: { preset: AreaPreset; area?: Area; size: number }) {
  const p = AREA_PRESETS[preset];
  const color = area?.color || p.color, fill = area?.fill || p.fill;
  const dashed = area?.dashed ?? p.dashed;
  const icon = area && area.icon !== undefined ? area.icon : p.icon;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x={2} y={4} width={24} height={20} rx={1} className={`swatch s-${color}${fill !== "none" ? " f-" + fill : ""}`} strokeDasharray={dashed ? "4 3" : undefined} />
      {icon && <image href={iconUrl(icon)} x={2} y={4} width={10} height={10} />}
    </svg>
  );
}
