// The app sidebar: labels or icons only. Below 1280px it starts as icons
// (there isn't room for both labels and wide pages), and expanding it there
// lasts for this visit. From 1280px it shows labels unless the person
// collapsed it, which is remembered in this browser.
//
// Kept outside React so every page (each renders its own AppLayout) sees
// the same state without a flash on navigation.

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "whatching:sidebar";
export const SIDEBAR_WIDE_QUERY = "(min-width: 1280px)";

type Pref = "expanded" | "collapsed";

let initialized = false;
let isWide = true;
let pref: Pref | null = null;
let narrowOverride: boolean | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

const init = () => {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    pref = stored === "expanded" || stored === "collapsed" ? stored : null;
  } catch {
    pref = null;
  }
  const query = window.matchMedia?.(SIDEBAR_WIDE_QUERY);
  isWide = query ? query.matches : true;
  query?.addEventListener?.("change", (event) => {
    isWide = event.matches;
    narrowOverride = null;
    emit();
  });
};

export const isSidebarCollapsed = () => {
  init();
  return isWide ? pref === "collapsed" : (narrowOverride ?? true);
};

export const toggleSidebar = () => {
  const next = !isSidebarCollapsed();
  if (isWide) {
    pref = next ? "collapsed" : "expanded";
    try {
      window.localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // Private mode: for this visit only.
    }
  } else {
    narrowOverride = next;
  }
  emit();
};

const subscribe = (listener: () => void) => {
  init();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whether the sidebar shows icons only. The server render shows labels. */
export const useSidebarCollapsed = () =>
  useSyncExternalStore(subscribe, isSidebarCollapsed, () => false);

/** For tests: forget everything read from the browser. */
export const resetSidebarState = () => {
  initialized = false;
  isWide = true;
  pref = null;
  narrowOverride = null;
};
