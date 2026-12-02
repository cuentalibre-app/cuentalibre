import { useContext, useEffect, useLayoutEffect } from "react";
import { UNSAFE_DataRouterContext, UNSAFE_DataRouterStateContext, useLocation } from "react-router";

/*
 * On wide screens the main panel scrolls on its own, so its corners stay in view; on narrower ones the
 * window scrolls. Only one of them ever scrolls, so the page's position is whichever isn't at 0.
 */

const MAIN_ID = "main";

function pageScrollTop() {
  return window.scrollY || document.getElementById(MAIN_ID)?.scrollTop || 0;
}

/** Scrolls the page, in the main panel or the window, whichever scrolls on this screen. */
export function scrollPageTo(top: number) {
  document.getElementById(MAIN_ID)?.scrollTo({ top });
  window.scrollTo({ top });
}

/** A malformed #fragment (`#%`) must not take the page down; it just matches nothing. */
function decodeHash(hash: string) {
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash;
  }
}

const savedPositions: Record<string, number> = {};

/**
 * React Router's `<ScrollRestoration />` for a page that may scroll inside the main panel: a new page
 * opens at the top (or at its #anchor), back/forward return to where the reader was, and navigations
 * with `preventScrollReset` stay put.
 */
export function PageScrollRestoration() {
  const router = useContext(UNSAFE_DataRouterContext)?.router;
  const state = useContext(UNSAFE_DataRouterStateContext);
  const location = useLocation();
  const restore = state?.restoreScrollPosition;
  const preventReset = state?.preventScrollReset;

  useEffect(() => {
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = "auto";
    };
  }, []);

  useLayoutEffect(() => router?.enableScrollRestoration(savedPositions, pageScrollTop), [router]);

  useLayoutEffect(() => {
    if (restore === false) return;
    if (typeof restore === "number") {
      scrollPageTo(restore);
      return;
    }
    if (location.hash) {
      const target = document.getElementById(decodeHash(location.hash.slice(1)));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    if (!preventReset) scrollPageTo(0);
  }, [location, restore, preventReset]);

  return null;
}
