import { useSyncExternalStore } from 'react';
import type { AnchorHTMLAttributes } from 'react';

// Keep existing shared hash URLs working without adding a history entry.
export function initializeRouting() {
  if (location.pathname === '/' && location.hash.startsWith('#/')) {
    const route = new URL(location.hash.slice(1), location.origin);
    if (route.origin === location.origin) {
      history.replaceState(null, '', `${route.pathname}${route.search || location.search}${route.hash}`);
    }
  }
  if (location.pathname === '/') history.replaceState(null, '', `/login${location.search}${location.hash}`);
}

export function navigate(path: string) {
  const url = new URL(path, location.href);
  if (url.origin !== location.origin) throw new Error('App navigation requires a same-origin URL');
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (next === `${location.pathname}${location.search}${location.hash}`) return;
  history.pushState(null, '', next);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function subscribe(change: () => void) {
  window.addEventListener('popstate', change);
  return () => window.removeEventListener('popstate', change);
}

export function useRoute() {
  return useSyncExternalStore(subscribe, () => location.pathname);
}

export function Link({ href, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} href={href} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      || (props.target && props.target !== '_self') || props.download != null || !href?.startsWith('/') || href.startsWith('//')) return;
    event.preventDefault();
    navigate(href);
  }}/>;
}
