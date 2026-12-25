/**
 * The phone's Back closes whatever is open on top of the page (a sheet, a photo, the full-screen counter)
 * instead of leaving the page. While anything is open there's one extra step in the history, on the same
 * address; Back uses it up. It's taken away again when the last one is closed another way.
 */
import { useEffect, useRef } from 'react';

const MARK = 'overlay';
const open: { close: () => void }[] = [];
/** Our extra step is in the history. */
let armed = false;
let timer: number | undefined;

const marked = () => Boolean((window.history.state as Record<string, unknown> | null)?.[MARK]);

/** Settles once everything that opened or closed in this tap has: one sheet often opens as another closes. */
function settle(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (open.length && !armed) {
      armed = true;
      // Same address and the router's own state, so for the router this is still the same page.
      window.history.pushState({ ...(window.history.state ?? {}), [MARK]: true }, '');
    } else if (!open.length && armed) {
      armed = false;
      // Not if closing it also opened another page: Back skips the step then (below).
      if (marked()) window.history.back();
    }
  }, 0);
}

window.addEventListener('popstate', () => {
  if (marked()) {
    // Back from another page onto a step left behind: nothing is open there any more, so keep going.
    if (!open.length) window.history.back();
    return;
  }
  if (!armed) return;
  armed = false;
  open[open.length - 1]?.close();
  settle(); // another one still open underneath: Back should close that one too
});

// The app was refreshed while something was open: its step is still in the history, so take it out
// (or use it, if something opens right away). Otherwise the next thing opened would need two Backs.
if (marked()) {
  armed = true;
  settle();
}

/** Close with the phone's Back while `isOpen`. */
export function useBackClose(isOpen: boolean, onClose: () => void): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!isOpen) return;
    const me = { close: () => close.current() };
    open.push(me);
    settle();
    return () => {
      open.splice(open.indexOf(me), 1);
      settle();
    };
  }, [isOpen]);
}
