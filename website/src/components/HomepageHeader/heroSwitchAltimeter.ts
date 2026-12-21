import {ALT_EASE, driveAltimeter} from './altimeterDriver';
import {n} from './heroSwitchGeometry';
import type {Mode, Run} from './heroSwitchRun';

type Direction = 'launch' | 'landing';

export type AltQuery = (sel: string) => HTMLElement | null;

/** Altimeter number lands (and the axis ladder stops) at these times. */
export const LAUNCH_LAND_MS = 1060;
export const LANDING_LAND_MS = 1000;

const REST_READING_OPACITY = 0.42;
const EASE_IO = 'cubic-bezier(.65,0,.35,1)';

/* Altimeter: place out, number to the scale centre (transform only), tick
 * band scroll, speed bar, rolling number; then back. */
/* Mobile: `start` holds everything at the start reading until then (the
 * View Transition variant starts when the reveal circle reaches the
 * altimeter), `tl` lets a run add a later-started timeline. */
export const animateAltimeter = (alt: AltQuery, run: Run, dir: Direction, mode: Mode, start = 0, tl = run.timeline) => {
  const launch = dir === 'launch';
  const end = tl.total;
  const landAt = mode === 'mobile' ? end : launch ? LAUNCH_LAND_MS : LANDING_LAND_MS;
  const ticks = alt('[data-alt-ticks]');
  const axis = mode === 'mobile' ? 'translateX' : 'translateY';
  const travel = (launch ? 1 : -1) * 120; // multiple of the 40px tick period
  tl.add(ticks, [
    {at: start, transform: `${axis}(0px)`, easing: ALT_EASE},
    {at: landAt, transform: `${axis}(${travel}px)`},
  ]);

  const reading = alt('[data-alt-reading]');
  const rest = REST_READING_OPACITY;
  if (mode === 'mobile') {
    const span = Math.min(150, (end - start) / 3);
    tl.add(reading, [
      {at: start, opacity: rest},
      {at: start + span, opacity: 1},
      {at: end - span, opacity: 1},
      {at: end, opacity: rest},
    ]);
  } else {
    const place = alt('[data-alt-place]');
    const band = ticks?.parentElement;
    const outEnd = 250;
    const backAt = landAt;
    // The number grows and lines up with the zero index (70% of the band),
    // which is where the speed bar starts.
    let lift = 'none';
    if (reading && band) {
      const r = reading.getBoundingClientRect();
      const b = band.getBoundingClientRect();
      lift = `translateY(${n(b.top + b.height * 0.7 - (r.top + r.height / 2))}px) scale(1.6)`;
    }
    tl.add(place, [
      {at: 0, opacity: rest, easing: 'ease-out'},
      {at: outEnd * 0.6, opacity: 0},
      {at: backAt + 60, opacity: 0, easing: 'ease-out'},
      {at: end, opacity: rest},
    ]);
    tl.add(reading, [
      {at: 0, opacity: rest, transform: 'none', easing: EASE_IO},
      {at: outEnd, opacity: 1, transform: lift},
      {at: backAt, opacity: 1, transform: lift, easing: EASE_IO},
      {at: end, opacity: rest, transform: 'none'},
    ]);
    const sp = launch ? [0, 330, 840, 940] : [0, 330, 780, 880];
    const br = launch ? [940, 1000, 1060] : [880, 940, 1000];
    tl.add(alt('[data-alt-speed]'), [
      {at: sp[0], transform: 'scaleY(0)', easing: 'ease-out'},
      {at: sp[1], transform: 'scaleY(1)'},
      {at: sp[2], transform: 'scaleY(1)', easing: 'ease-in'},
      {at: sp[3], transform: 'scaleY(0)'},
    ]);
    tl.add(alt('[data-alt-brake]'), [
      {at: br[0], transform: 'scaleY(0)', easing: 'ease-out'},
      {at: br[1], transform: 'scaleY(1)', easing: 'ease-in'},
      {at: br[2], transform: 'scaleY(0)'},
    ]);
  }

  const value = alt('[data-alt-value]');
  const unit = alt('[data-alt-unit]');
  if (value && unit) run.stops.push(driveAltimeter(value, unit, launch ? 0 : 1, start, landAt));
};
