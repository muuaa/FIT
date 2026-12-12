/**
 * Which reminders show on the "My reminders" home-screen widget (kept on this phone: each of you has your own).
 * None chosen: the widget shows all your custom reminders.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'fit.widget.reminders';
const subs = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    cache = Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    cache = [];
  }
  return cache;
}

export function toggleWidgetPin(id: string): void {
  const now = read();
  const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* kept for this session */
  }
  subs.forEach((f) => f());
}

export function useWidgetPins(): string[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    read,
    read,
  );
}

/** The phone has the app's home-screen widgets (the Android app, not the website). */
export const canPinToWidget = (): boolean => Boolean((window as { BTNative?: { widgetUpdate?: unknown } }).BTNative?.widgetUpdate);
