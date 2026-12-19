const MOBILE_NOTICE_MEDIA_QUERY = '(max-width: 768px), (pointer: coarse)';

export interface MobileNotice {
  readonly element: HTMLElement;
  isActive(): boolean;
  dispose(): void;
}

/**
 * Renders a polite Spanish desktop-first notice recommending a physical keyboard
 * on narrow or coarse-pointer touch viewports.
 */
export function createMobileNotice(): MobileNotice {
  const notice = document.createElement('aside');
  notice.className = 'mobile-notice';
  notice.dataset.mobileNotice = '';
  notice.setAttribute('role', 'status');
  notice.setAttribute('aria-live', 'polite');

  const card = document.createElement('div');
  card.className = 'mobile-notice-card';

  const brand = document.createElement('p');
  brand.className = 'mobile-notice-brand';
  brand.textContent = 'wavetype';

  const title = document.createElement('h2');
  title.className = 'mobile-notice-title';
  title.textContent = 'Diseñado para teclado físico';

  const body = document.createElement('p');
  body.className = 'mobile-notice-body';
  body.textContent =
    'Wavetype está pensado para pantallas de escritorio y un teclado físico, para disfrutar mejor de las tildes y la ñ.';

  const hint = document.createElement('p');
  hint.className = 'mobile-notice-hint';
  hint.textContent = 'Ábrelo en un ordenador o amplía la ventana para empezar a jugar.';

  card.append(brand, title, body, hint);
  notice.append(card);

  let active = false;

  const applyVisibility = (isMobile: boolean): void => {
    active = isMobile;
    notice.dataset.visible = isMobile ? 'true' : 'false';
    notice.setAttribute('aria-hidden', isMobile ? 'false' : 'true');
  };

  let mediaQuery: MediaQueryList | null = null;
  const handleChange = (event: MediaQueryListEvent): void => {
    applyVisibility(event.matches);
  };

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia(MOBILE_NOTICE_MEDIA_QUERY);
    applyVisibility(mediaQuery.matches);
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
    }
  } else {
    applyVisibility(false);
  }

  return {
    element: notice,
    isActive: () => active,
    dispose(): void {
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleChange);
      }
      mediaQuery = null;
      notice.remove();
    },
  };
}
