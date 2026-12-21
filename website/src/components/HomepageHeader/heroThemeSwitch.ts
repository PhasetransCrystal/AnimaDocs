/* Hero theme switch choreography (artifacts/handoff/hero-launch-landing-spec.md).
 * Desktop: WAAPI timelines over whole SVG layers plus a light actor overlay.
 * Mobile (≤640px): View Transition circle reveal from the top centre.
 * Every animation is cancelled at the end, so the static plate is the end
 * state and nothing has to be swapped back by hand. */
import {heroSwitchState, setHeroSwitchHandler} from '@site/src/utils/heroSwitchHook';

import {createPlateCache, type PlateCache} from './heroPlateCache';
import {createSceneBake, type SceneBake} from './heroSceneBake';
import {animateAltimeter} from './heroSwitchAltimeter';
import {createDesktopChoreography, INK_LEAD_MS, LANDING_MS, LAUNCH_MS} from './heroSwitchDesktop';
import {heroVisible, measure} from './heroSwitchGeometry';
import {createHeroInk} from './heroSwitchInk';
import {createMobileChoreography, mobileVariant} from './heroSwitchMobile';
import type {Mode, Run} from './heroSwitchRun';
import {Timeline} from './heroSwitchTimeline';

/** Night plate stays pre-mounted this long after the pointer/focus leaves. */
const PRIME_RELEASE_MS = 1500;
const WATCHDOG_PAD_MS = 400;
const MOBILE_MAX_WIDTH = 640;
const TOGGLE_SELECTOR = '[class*="colorModeToggle"] button';

/**
 * Wire the hero choreography into themeTransition.ts. `art` is the
 * [data-hero-art] element, `altimeter` the [data-altimeter] block.
 */
export function installHeroThemeSwitch(
  art: HTMLElement,
  altimeter: HTMLElement | null,
  logo?: {light: string; dark: string},
): () => void {
  const root = document.documentElement;
  let current: Run | null = null;

  const alt = (sel: string) => altimeter?.querySelector<HTMLElement>(sel) ?? null;
  const toggles = () => document.querySelectorAll(TOGGLE_SELECTOR);

  /* Pre-mount: when a pointer or focus reaches the toggle in light mode, mount
   * the night plate (with its filters) under the opaque day plate and promote
   * the hero layers, so the click does not pay for first raster + layer
   * creation on frame 1. Purely a warm-up: nothing visible changes. */
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let releaseTimer = 0;
  const unprime = () => {
    window.clearTimeout(releaseTimer);
    delete art.dataset.heroPrimed;
  };
  const prime = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(TOGGLE_SELECTOR)) return;
    window.clearTimeout(releaseTimer);
    if (current || reducedMotion.matches || root.dataset.theme === 'dark') return;
    if (window.innerWidth <= MOBILE_MAX_WIDTH) return;
    art.dataset.heroPrimed = '';
  };
  const release = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(TOGGLE_SELECTOR)) return;
    window.clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => {
      if (!current) unprime();
    }, PRIME_RELEASE_MS);
  };
  /* Lite tier (heroArtLite.ts flags the art host on low-end devices, and as
   * 'pending' until the probe has a verdict). Only then are background plates
   * pre-rendered to half-resolution bitmaps in idle time, so the switch fades
   * bitmaps instead of re-rasterising the SVG plates. A full verdict drops
   * the cache again. */
  const isLite = () => art.closest('[data-art-lite]') !== null;
  const narrow = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`);
  /* Per-layer plates serve only the desktop choreography: phones never use
   * them, and a hidden page must not serialise / decode SVG in idle time. */
  let plates: PlateCache | null = null;
  const syncPlates = () => {
    const want = isLite() && !reducedMotion.matches && !narrow.matches;
    if (plates && !want && current === null) {
      plates.dispose();
      plates = null;
    }
    if (plates || !want) return;
    plates = createPlateCache(art, {
      // Probe windows (heroArtLite.ts) measure the idle hero; stay out of them.
      busy: () => document.hidden || current !== null || art.dataset.heroPrimed !== undefined
        || art.closest('[data-art-paused], [data-art-probe]') !== null,
    });
  };
  const liteObserver = new MutationObserver(syncPlates);
  if (art.parentElement) liteObserver.observe(art.parentElement, {attributes: true, attributeFilter: ['data-art-lite']});
  syncPlates();
  /* Phones: one baked bitmap per scene for the plate variant of the switch. */
  let bake: SceneBake | null = null;
  const syncBake = () => {
    syncPlates();
    if (bake || reducedMotion.matches || !narrow.matches) return;
    bake = createSceneBake(art, {
      busy: () => current !== null || art.closest('[data-art-paused]') !== null,
    });
  };
  narrow.addEventListener('change', syncBake);
  syncBake();

  const primeEvents = ['pointerover', 'pointerdown', 'focusin'] as const;
  const releaseEvents = ['pointerout', 'focusout'] as const;

  const finish = (run: Run) => {
    if (run.done) return;
    run.done = true;
    run.timers.forEach((id) => window.clearTimeout(id));
    run.stops.forEach((stop) => stop());
    if (!run.flipped && root.dataset.theme !== run.target) {
      run.flipped = true;
      run.flip();
    }
    // Same task as the global flip, so the inked scopes never show a frame of
    // the old theme in between.
    clearInk();
    // Cancelling drops every layer back to its static styles = end state.
    run.timeline.cancel();
    run.extra.forEach((anim) => anim.cancel());
    delete root.dataset.heroSwitching;
    root.classList.remove('hero-vt');
    unprime();
    toggles().forEach((button) => button.removeAttribute('aria-disabled'));
    if (altimeter) {
      delete altimeter.dataset.live;
      delete altimeter.dataset.hold;
    }
    const value = alt('[data-alt-value]');
    const unit = alt('[data-alt-unit]');
    if (value) value.textContent = '';
    if (unit) unit.textContent = '';
    if (current === run) current = null;
    // A tier verdict that landed mid-run was held back; apply it now.
    syncPlates();
    // Let the data-theme MutationObserver in themeTransition.ts see `active`
    // first so it does not start the class crossfade on our own flip.
    queueMicrotask(() => {
      if (!current) heroSwitchState.active = false;
    });
  };

  const begin = (mode: Mode, total: number, flip: () => void, target: Run['target'], watchdog = total + WATCHDOG_PAD_MS): Run => {
    const run: Run = {target, flipped: false, done: false, flip, timeline: new Timeline(total), extra: [], timers: [], stops: []};
    current = run;
    heroSwitchState.active = true;
    root.dataset.heroSwitching = mode;
    toggles().forEach((button) => button.setAttribute('aria-disabled', 'true'));
    if (altimeter) {
      altimeter.dataset.live = '';
      altimeter.dataset.hold = target === 'dark' ? 'day' : 'night';
    }
    run.timers.push(window.setTimeout(() => finish(run), watchdog));
    return run;
  };

  const {clearInk, inkAt} = createHeroInk(root, logo);

  const flipAt = (run: Run, ms: number) => {
    run.timers.push(
      window.setTimeout(() => {
        if (run.done || run.flipped) return;
        run.flipped = true;
        run.flip();
      }, ms),
    );
  };

  const {setupAxis, buildLaunch, buildLanding, flipTime} = createDesktopChoreography(art, () => plates);

  /* Desktop run: both plates mounted, shared clock, flip mid-way. */
  const runDesktop = (flip: () => void, target: Run['target']) => {
    const launch = target === 'dark';
    const total = launch ? LAUNCH_MS : LANDING_MS;
    const run = begin('desktop', total, flip, target);
    const g = measure(art);
    setupAxis(g);
    const lite = isLite();
    if (launch) buildLaunch(run, g, lite);
    else buildLanding(run, g, lite);
    animateAltimeter(alt, run, launch ? 'launch' : 'landing', 'desktop');
    /* Lite inks only the hero scopes (cheap, no fade), so it needs less lead
     * than the global flip: 100ms lead inked the title while it was still on
     * the old backdrop. */
    if (lite) inkAt(run, flipTime(g, launch, INK_LEAD_MS));
    else flipAt(run, flipTime(g, launch));
    Promise.all(run.timeline.anims.map((anim) => anim.finished)).then(
      () => finish(run),
      () => finish(run),
    );
  };

  const {runMobilePlate, runMobileVT} = createMobileChoreography(art, root, () => bake, alt, begin, finish, inkAt);

  const handler = (flip: () => void): boolean => {
    if (current) return true;
    if (typeof art.animate !== 'function' || !heroVisible(art)) return false;
    const target: Run['target'] = root.dataset.theme === 'dark' ? 'light' : 'dark';
    if (window.innerWidth <= MOBILE_MAX_WIDTH) {
      // Plate variant falls back to the View Transition until its bake is ready.
      if (mobileVariant() === 'plate' && runMobilePlate(flip, target)) return true;
      return runMobileVT(flip, target);
    }
    runDesktop(flip, target);
    return true;
  };

  // External theme change (other tab) or hidden tab -> jump to end state.
  const observer = new MutationObserver(() => {
    if (current && !current.flipped) finish(current);
  });
  observer.observe(root, {attributes: true, attributeFilter: ['data-theme']});
  const onVisibility = () => {
    if (document.hidden && current) finish(current);
  };
  document.addEventListener('visibilitychange', onVisibility);
  primeEvents.forEach((type) => document.addEventListener(type, prime, true));
  releaseEvents.forEach((type) => document.addEventListener(type, release, true));
  const unregister = setHeroSwitchHandler(handler);

  return () => {
    unregister();
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    primeEvents.forEach((type) => document.removeEventListener(type, prime, true));
    releaseEvents.forEach((type) => document.removeEventListener(type, release, true));
    if (current) finish(current);
    unprime();
    liteObserver.disconnect();
    narrow.removeEventListener('change', syncBake);
    plates?.dispose();
    plates = null;
    bake?.dispose();
    bake = null;
  };
}
