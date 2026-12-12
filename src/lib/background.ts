/**
 * The Android app can run the site unseen (a home-screen widget tap, or the widget's hourly refresh):
 * it loads /FIT/?bg=1 in a hidden web view, which saves the taps, syncs, refreshes the widget and closes.
 * Nothing on screen, so nothing that asks or shows anything (health sync, update checks…) runs then.
 */
export const BACKGROUND = typeof location !== 'undefined' && /[?&]bg=1\b/.test(location.search);
