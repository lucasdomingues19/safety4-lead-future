import { useEffect } from 'react';
import { trackClick } from '@/utils/analytics';

// How long to wait for a button's own handler to change the page (navigate, async redirect) before
// deciding the click stayed on the page.
const NAVIGATION_GRACE_MS = 400;

/**
 * Component that automatically tracks clicks on important elements
 * Wrap this around sections you want to track
 *
 * Every click is recorded once, with the address it led to:
 * - links: their href
 * - buttons: data-href, the form's action attribute, or the page the click navigated to;
 *   a button that stays on the page (opens a menu, accepts cookies) is recorded with in_page: true
 */
export const AnalyticsTracker = ({ children }: { children: React.ReactNode }) => {
  useEffect(() => {
    // The address before the click, taken when the press starts, so a navigation done by the
    // button's own handler (which runs before this listener) can be detected.
    let addressBeforeClick = window.location.href;
    const rememberAddress = () => {
      addressBeforeClick = window.location.href;
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const before = addressBeforeClick;

      // Elements tagged with data-track are recorded once, with their link (href or data-href) when they have one.
      const trackable = target.closest('[data-track]') as HTMLElement | null;
      if (trackable) {
        trackClick('cta', {
          name: trackable.getAttribute('data-track'),
          text: trackable.textContent?.trim(),
          href: trackable.dataset.href || trackable.closest('a')?.href || null,
        });
        return;
      }

      // Links (including buttons inside a link): one event, with the link's address.
      const link = target.closest('a');
      if (link) {
        trackClick('link', {
          text: link.textContent?.trim(),
          href: link.href,
          id: link.id,
        });
        return;
      }

      const button = target.closest('button');
      if (!button) return;

      const base = {
        text: button.textContent?.trim() || 'Unknown Button',
        id: button.id,
        className: button.className,
      };
      const record = (href: string | null) =>
        trackClick('button', href ? { ...base, href } : { ...base, href: null, in_page: true });

      const explicit = button.dataset.href || button.form?.getAttribute('action') || null;
      if (explicit) {
        record(new URL(explicit, window.location.href).href);
      } else if (window.location.href !== before) {
        record(window.location.href);
      } else {
        window.setTimeout(() => {
          record(window.location.href !== before ? window.location.href : null);
        }, NAVIGATION_GRACE_MS);
      }
    };

    document.addEventListener('pointerdown', rememberAddress, true);
    document.addEventListener('keydown', rememberAddress, true);
    document.addEventListener('click', handleClick);

    return () => {
      document.removeEventListener('pointerdown', rememberAddress, true);
      document.removeEventListener('keydown', rememberAddress, true);
      document.removeEventListener('click', handleClick);
    };
  }, []);

  return <>{children}</>;
};
