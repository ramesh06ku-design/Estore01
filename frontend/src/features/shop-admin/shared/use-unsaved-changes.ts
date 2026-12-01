import { useEffect, useRef } from 'react';

export function useUnsavedChanges(dirty: boolean, message = 'Discard your unsaved changes and leave this page?') {
  const restoring = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target || anchor.origin !== location.origin || anchor.pathname === location.pathname) return;
      if (!confirm(message)) { event.preventDefault(); event.stopPropagation(); }
    };
    const popState = () => {
      if (restoring.current) { restoring.current = false; return; }
      if (!confirm(message)) { restoring.current = true; history.go(1); }
    };
    addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', click, true);
    addEventListener('popstate', popState);
    return () => { removeEventListener('beforeunload', beforeUnload); document.removeEventListener('click', click, true); removeEventListener('popstate', popState); };
  }, [dirty, message]);
}
