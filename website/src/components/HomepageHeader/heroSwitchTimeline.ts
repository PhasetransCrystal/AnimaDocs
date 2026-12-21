export type Key = Record<string, string | number | undefined> & {at: number};
type Target = Element | null | undefined;

/** Shared clock: every animation spans the whole switch so offsets line up. */
export class Timeline {
  readonly anims: Animation[] = [];

  constructor(readonly total: number) {}

  add(el: Target, keys: Key[], pseudoElement?: string): void {
    if (!el || keys.length === 0) return;
    // Offsets are clamped to be non-decreasing: a staggered key that runs
    // past a later fixed key would otherwise make animate() throw.
    let floor = 0;
    const frames: Keyframe[] = keys.map(({at, easing, ...props}) => {
      floor = Math.max(floor, Math.min(1, Math.max(0, at / this.total)));
      return {...props, offset: floor, ...(easing ? {easing: String(easing)} : {})};
    });
    // Hold the first / last values across the rest of the clock.
    if (frames[0].offset !== 0) frames.unshift({...frames[0], offset: 0, easing: 'linear'});
    const last = frames[frames.length - 1];
    if (last.offset !== 1) frames.push({...last, offset: 1});
    this.anims.push(el.animate(frames, {duration: this.total, fill: 'both', ...(pseudoElement ? {pseudoElement} : {})}));
  }

  each(list: ArrayLike<Element>, keys: (index: number, el: Element) => Key[]): void {
    for (let i = 0; i < list.length; i += 1) this.add(list[i], keys(i, list[i]));
  }

  cancel(): void {
    for (const anim of this.anims) anim.cancel();
    this.anims.length = 0;
  }
}

export const cssBezier = (c: readonly number[]) => `cubic-bezier(${c.join(',')})`;
