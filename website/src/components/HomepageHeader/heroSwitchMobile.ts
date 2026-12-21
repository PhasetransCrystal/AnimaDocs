import {bezier, writeAltitude} from './altimeterDriver';
import type {SceneBake} from './heroSceneBake';
import {animateAltimeter, type AltQuery} from './heroSwitchAltimeter';
import {measure, n, timeAtRadius, titleDistance, type Point} from './heroSwitchGeometry';
import type {BeginRun, Run} from './heroSwitchRun';
import {cssBezier, Timeline} from './heroSwitchTimeline';

type ViewTransitionLike = {ready: Promise<void>; finished: Promise<void>; skipTransition?: () => void};
type VTDocument = {startViewTransition?: (update: () => void) => ViewTransitionLike};

const MOBILE_FADE_MS = 180;
const MOBILE_REVEAL_MS = 600;
/** Mobile reveal circle curve (both variants). */
const MOBILE_CURVE = [0.6, 0, 0.3, 1] as const;
/** Plate variant: one clock for circle, altimeter and ink. */
const MOBILE_PLATE_MS = 760;
/** Keyframe samples of the plate circle (scale / counter-scale pairs). */
const MOBILE_PLATE_STEPS = 36;
/** View Transition variant: capture + reveal can outlast the nominal clock on
 * slow phones; ending early would cut the reveal (end-frame jump). */
const MOBILE_VT_WATCHDOG_MS = 2600;
/** ?heroSwitch=plate|vt picks the mobile variant (kept in localStorage). */
const MOBILE_VARIANT_KEY = 'anima-hero-mobile-switch';

/* Mobile variant pick: ?heroSwitch=plate|vt (remembered), default plate. */
export const mobileVariant = (): 'plate' | 'vt' => {
  try {
    const asked = new URLSearchParams(window.location.search).get('heroSwitch');
    if (asked === 'plate' || asked === 'vt') window.localStorage.setItem(MOBILE_VARIANT_KEY, asked);
    return window.localStorage.getItem(MOBILE_VARIANT_KEY) === 'vt' ? 'vt' : 'plate';
  } catch {
    return 'plate';
  }
};

/* Circle keys for the plate variant: host scale s about the circle centre,
 * inner counter-scale 1/s. Both interpolate linearly between samples, so
 * samples are added until neighbouring radii differ by <= 20% (the product
 * s * 1/s then stays within ~1% of 1 between samples: no visible wobble). */
const plateCircle = (R: number, total: number): Array<{at: number; s: number}> => {
  const ease = bezier(...MOBILE_CURVE);
  const r0 = 2;
  const radius = (t: number) => r0 + (R - r0) * ease(t);
  const times: number[] = [];
  for (let i = 0; i <= MOBILE_PLATE_STEPS; i += 1) times.push(i / MOBILE_PLATE_STEPS);
  const out: number[] = [times[0]];
  for (let i = 1; i < times.length; i += 1) {
    const split = (a: number, b: number, depth: number) => {
      if (depth < 8 && radius(b) / radius(a) > 1.2) {
        const m = (a + b) / 2;
        split(a, m, depth + 1);
        split(m, b, depth + 1);
      } else {
        out.push(b);
      }
    };
    split(times[i - 1], times[i], 0);
  }
  return out.map((t) => ({at: t * total, s: radius(t) / R}));
};

export function createMobileChoreography(
  art: HTMLElement,
  root: HTMLElement,
  getBake: () => SceneBake | null,
  alt: AltQuery,
  begin: BeginRun,
  finish: (run: Run) => void,
  inkAt: (run: Run, ms: number) => void,
) {
  const q = (sel: string) => art.querySelector(sel);
  const scene = (name: 'day' | 'night') => q(`[data-hero-scene="${name}"]`);

  /* Plate variant (no View Transition): base = live current scene (loops
   * paused by useHeroPaging while switching), mask = a circle from the top
   * centre, top = the incoming scene as one pre-baked bitmap. Circle and
   * counter-scale are compositor transforms, so main-thread stalls (the ink
   * restyle) do not stall the reveal. Hero copy inks as the edge passes the
   * title; the document flips once at the end, under a fully covered art. */
  const runMobilePlate = (flip: () => void, target: Run['target']): boolean => {
    const to = target === 'dark' ? 'night' : 'day';
    const host = getBake()?.get(to) ?? null;
    const inner = host?.firstElementChild as HTMLElement | null;
    if (!host || !inner) return false;
    const total = MOBILE_PLATE_MS;
    const run = begin('mobile', total, flip, target);
    const g = measure(art);
    const a = art.getBoundingClientRect();
    // Top centre of the viewport, in art-local px.
    const c: Point = [window.innerWidth / 2 - a.left, -a.top];
    const R = Math.hypot(Math.max(c[0], g.w - c[0]), Math.max(c[1], g.h - c[1])) + 2;
    host.style.left = `${n(c[0] - R)}px`;
    host.style.top = `${n(c[1] - R)}px`;
    host.style.width = host.style.height = `${n(2 * R)}px`;
    inner.style.left = `${n(R - c[0])}px`;
    inner.style.top = `${n(R - c[1])}px`;
    inner.style.width = `${g.w}px`;
    inner.style.height = `${g.h}px`;
    host.dataset.live = '';
    run.stops.push(() => {
      delete host.dataset.live;
      ['left', 'top', 'width', 'height'].forEach((p) => {
        host.style.removeProperty(p);
        inner.style.removeProperty(p);
      });
    });
    const keys = plateCircle(R, total);
    run.timeline.add(host, keys.map(({at, s}) => ({at, transform: `scale(${s.toFixed(5)})`, transformOrigin: '50% 50%'})));
    run.timeline.add(inner, keys.map(({at, s}) => ({
      at, transform: `scale(${(1 / s).toFixed(5)})`, transformOrigin: `${n(c[0])}px ${n(c[1])}px`,
    })));
    animateAltimeter(alt, run, target === 'dark' ? 'launch' : 'landing', 'mobile');
    const d = titleDistance(art, c);
    const inkTime = d === null || d >= R
      ? total / 2
      : timeAtRadius(d, 2, R, {from: 0, to: total, curve: MOBILE_CURVE});
    inkAt(run, Math.round(Math.min(total - 60, inkTime)));
    Promise.all(run.timeline.anims.map((anim) => anim.finished)).then(
      () => finish(run),
      () => finish(run),
    );
    return true;
  };

  /* View Transition variant: fade current plate, then a circle View
   * Transition from the top centre; the new side is live. */
  const runMobileVT = (flip: () => void, target: Run['target']): boolean => {
    const doc = document as Document & VTDocument;
    if (typeof doc.startViewTransition !== 'function') return false;
    const total = MOBILE_FADE_MS + MOBILE_REVEAL_MS;
    const run = begin('mobile', total, flip, target, MOBILE_VT_WATCHDOG_MS);
    const from = target === 'dark' ? 'day' : 'night';
    const to = target === 'dark' ? 'night' : 'day';
    run.timeline.add(scene(from), [
      {at: 0, opacity: 1, easing: 'ease-out'},
      {at: MOBILE_FADE_MS, opacity: 0},
    ]);
    const launch = target === 'dark';
    // The old snapshot freezes whatever the altimeter shows at capture time,
    // so it holds the start reading until the reveal; the live (new) side
    // starts rolling as the circle edge reaches it (see vt.ready below).
    const value = alt('[data-alt-value]');
    const unit = alt('[data-alt-unit]');
    if (value && unit) writeAltitude(value, unit, launch ? 0 : 1);
    run.timers.push(
      window.setTimeout(() => {
        if (run.done) return;
        let vt: ViewTransitionLike;
        try {
          vt = doc.startViewTransition!(() => {
            if (run.done || run.flipped) return;
            root.classList.add('hero-vt');
            run.flipped = true;
            run.flip();
            const incoming = scene(to);
            if (incoming) {
              run.extra.push(
                incoming.animate([{opacity: 0}, {opacity: 1}], {duration: 450, delay: 150, easing: 'ease-out', fill: 'both'}),
              );
            }
          });
        } catch {
          finish(run);
          return;
        }
        // A run ended early (hidden page, watchdog) must not leave the
        // browser holding and compositing full-page snapshots.
        run.stops.push(() => {
          try { vt.skipTransition?.(); } catch { /* already finished */ }
        });
        vt.ready
          .then(() => {
            if (run.done) return;
            /* The snapshot box is the "snapshot containing block" (largest
             * viewport incl. collapsed browser bars), not innerHeight. A
             * percentage radius refers to that box: r% = r * hypot(w, h) /
             * sqrt(2), and the farthest corner from the top centre is
             * hypot(w / 2, h) <= sqrt(2) * hypot(w, h) / sqrt(2) for every
             * aspect ratio, so 142% always covers the whole box. */
            run.extra.push(
              root.animate(
                {clipPath: ['circle(0% at 50% 0%)', 'circle(142% at 50% 0%)']},
                {duration: MOBILE_REVEAL_MS, easing: cssBezier(MOBILE_CURVE), pseudoElement: '::view-transition-new(root)', fill: 'both'},
              ),
            );
            // Altimeter on the reveal clock from its first frame, like the
            // plate variant: waiting for the edge to reach the altimeter read
            // as a stalled number.
            const altTl = new Timeline(MOBILE_REVEAL_MS);
            run.stops.push(() => altTl.cancel());
            animateAltimeter(alt, run, launch ? 'launch' : 'landing', 'mobile', 0, altTl);
          })
          .catch(() => undefined);
        vt.finished.then(
          () => finish(run),
          () => finish(run),
        );
      }, MOBILE_FADE_MS),
    );
    return true;
  };

  return {runMobilePlate, runMobileVT};
}
