import {bezier} from './altimeterDriver';

/* Plate geometry: viewBox 1440x900, preserveAspectRatio xMidYMin slice. */
export type Geometry = {w: number; h: number; s: number; ox: number};
export type Point = [number, number];

export function measure(art: HTMLElement): Geometry {
  const w = art.clientWidth;
  const h = art.clientHeight;
  const s = Math.max(w / 1440, h / 900);
  return {w, h, s, ox: (w - 1440 * s) / 2};
}

export const toPx = (g: Geometry, x: number, y: number): Point => [g.ox + x * g.s, y * g.s];
export const farthest = (g: Geometry, [x, y]: Point) => Math.hypot(Math.max(x, g.w - x), Math.max(y, g.h - y));
export const n = (v: number) => v.toFixed(2);
export const clip = (r: number, [x, y]: Point) => `circle(${n(r)}px at ${n(x)}px ${n(y)}px)`;
/** The colour layer is a 200px disc; place its centre at p with radius r. */
export const disc = (r: number, [x, y]: Point) =>
  `translate(${n(x - 100)}px, ${n(y - 100)}px) scale(${(Math.max(r, 0.01) / 100).toFixed(4)})`;
/** Actor transforms are in viewBox units (transform-box: view-box). */
export const move = (x: number, y: number, scale = 1) => `translate(${n(x)}px, ${n(y)}px) scale(${scale})`;
const shift = (x: number, y: number) => `translate(${n(x)}px, ${n(y)}px)`;

/** Time at which an eased radius r0 -> r1 over [from, to] reaches `r`. */
export function timeAtRadius(r: number, r0: number, r1: number, seg: {from: number; to: number; curve: readonly number[]}): number {
  const [x1, y1, x2, y2] = seg.curve;
  const ease = bezier(x1, y1, x2, y2);
  const target = (r - r0) / (r1 - r0);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (ease(mid) < target) lo = mid;
    else hi = mid;
  }
  return seg.from + (seg.to - seg.from) * ((lo + hi) / 2);
}

/** Distance from the clip centre to the hero title centre (art-local px). */
export function titleDistance(art: HTMLElement, [x, y]: Point): number | null {
  const title = art.closest('header')?.querySelector('h1');
  if (!title) return null;
  const a = art.getBoundingClientRect();
  const t = title.getBoundingClientRect();
  return Math.hypot(t.left + t.width / 2 - a.left - x, t.top + t.height / 2 - a.top - y);
}

export function heroVisible(art: HTMLElement): boolean {
  const rect = art.getBoundingClientRect();
  const view = window.innerHeight;
  const shown = Math.min(rect.bottom, view) - Math.max(rect.top, 0);
  return rect.height > 0 && shown / Math.min(rect.height, view) >= 0.5;
}
