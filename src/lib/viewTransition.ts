import type { NavigateFunction, NavigateOptions, To } from 'react-router-dom';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function navigateWithTransition(
  navigate: NavigateFunction,
  to: To,
  options?: NavigateOptions
): void {
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  const focusMainHeading = () => {
    requestAnimationFrame(() => {
      const heading = document.querySelector('main h1, .topbar h1') as HTMLElement | null;
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    });
  };

  if (!doc.startViewTransition || prefersReducedMotion()) {
    navigate(to, options);
    focusMainHeading();
    return;
  }

  const transition = doc.startViewTransition(() => {
    navigate(to, options);
  });
  transition.finished.finally(focusMainHeading);
}
