import type { ClockAdapter } from '../types';

export function createBrowserClock(): ClockAdapter {
  return {
    now: () => performance.now(),
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
  };
}
