import type {Run} from './heroSwitchRun';

export function createHeroInk(root: HTMLElement, logo?: {light: string; dark: string}) {
  /* Lite ink: at the visual flip time only the hero text scopes
   * ([data-hero-ink], index.tsx) take the target theme through a local
   * data-theme; the document flip waits for finish(), when the motion has
   * settled. The global flip restyles and repaints the whole page (art
   * included) and was the longest frame of the fast phase on low-end GPUs. */
  const inkScopes = () => document.querySelectorAll<HTMLElement>('[data-hero-ink]');
  /* The Docusaurus navbar is not ours to mark up; it joins the ink scope only
   * for the duration of the run (data-hero-ink-temp marks the borrowed attr). */
  /* The logo <img> belongs to React (ThemedImage keyed by colour mode): after
   * the document flip React mounts a fresh <img> for the new mode, so the
   * borrowed source is only put back when the run ends without a flip. */
  let borrowedLogo: {img: HTMLImageElement; src: string; target: string} | null = null;
  // Warm both marks so the swap never shows an empty frame while loading.
  if (logo) [logo.light, logo.dark].forEach((src) => { new Image().src = src; });
  const clearInk = () => {
    inkScopes().forEach((el) => {
      el.removeAttribute('data-theme');
      if (el.hasAttribute('data-hero-ink-temp')) {
        el.removeAttribute('data-hero-ink');
        el.removeAttribute('data-hero-ink-temp');
      }
    });
    if (borrowedLogo && root.dataset.theme !== borrowedLogo.target) {
      borrowedLogo.img.src = borrowedLogo.src;
    }
    borrowedLogo = null;
  };
  const inkAt = (run: Run, ms: number) => {
    run.timers.push(
      window.setTimeout(() => {
        if (run.done || run.flipped) return;
        const navbar = document.querySelector<HTMLElement>('.navbar');
        if (navbar && !navbar.hasAttribute('data-hero-ink')) {
          navbar.setAttribute('data-hero-ink', '');
          navbar.setAttribute('data-hero-ink-temp', '');
        }
        const img = navbar?.querySelector<HTMLImageElement>('.navbar__logo img');
        if (logo && img && !borrowedLogo) {
          borrowedLogo = {img, src: img.getAttribute('src') ?? '', target: run.target};
          img.src = run.target === 'dark' ? logo.dark : logo.light;
        }
        inkScopes().forEach((el) => el.setAttribute('data-theme', run.target));
      }, ms),
    );
  };

  return {clearInk, inkAt};
}
