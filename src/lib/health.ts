/**
 * Health Connect (Android app only): steps, sleep, weight and period days shared there by Samsung
 * Health and other health apps flow into the app's own entries, so they show everywhere (and to
 * your partner) as if you'd typed them in. Your own entries always win over imported ones.
 */
import { useEffect } from 'react';
import { all, isViewingPartner, upsert } from './localDb';
import { queryClient } from './queryClient';

export type HealthStatus = 'web' | 'unsupported' | 'none' | 'partial' | 'granted';

interface HealthBridge {
  healthStatus?: () => string;
  healthConnect?: () => void;
  healthRead?: (days: number) => void;
  healthSettings?: () => void;
}
interface HealthDay {
  date: string;
  steps?: number;
  sleep?: { bed: string; wake: string; minutes: number; napMin: number };
  weightKg?: number;
  period?: boolean;
}

const w = window as unknown as {
  BTNative?: HealthBridge;
  __btHealthPerm?: (s: string) => void;
  __btHealthData?: (json: string) => void;
};
const bridge = () => (w.BTNative?.healthStatus ? w.BTNative : null);

/** Marks sleep entries that came from Health Connect (so a later sync may update them). */
export const HEALTH_NOTE = 'From Health Connect';
const LAST_KEY = 'fit.health.last';

export function healthStatus(): HealthStatus {
  const b = bridge();
  if (!b) return 'web';
  const s = b.healthStatus!();
  return s === 'granted' || s === 'partial' || s === 'none' ? s : 'unsupported';
}

export function connectHealth(): Promise<HealthStatus> {
  const b = bridge();
  if (!b?.healthConnect) return Promise.resolve(healthStatus());
  return new Promise((resolve) => {
    w.__btHealthPerm = () => resolve(healthStatus());
    b.healthConnect!();
  });
}

export function openHealthSettings(): void {
  bridge()?.healthSettings?.();
}

function readHealth(days: number): Promise<HealthDay[]> {
  const b = bridge();
  if (!b?.healthRead) return Promise.reject(new Error('Health Connect is only in the Android app'));
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Health Connect didn’t answer')), 45_000);
    w.__btHealthData = (json) => {
      window.clearTimeout(timer);
      try {
        const r = JSON.parse(json) as { ok: boolean; days?: HealthDay[]; error?: string };
        if (r.ok) resolve(r.days ?? []);
        else reject(new Error(r.error || 'Health Connect failed'));
      } catch (e) {
        reject(e);
      }
    };
    b.healthRead!(days);
  });
}

export function lastHealthSync(): number {
  try {
    return Number(localStorage.getItem(LAST_KEY) ?? 0);
  } catch {
    return 0;
  }
}

export interface SyncResult {
  steps: number;
  sleep: number;
  weight: number;
  period: number;
}

/** Bring the last `days` days in from Health Connect. */
export async function syncHealth(days = 14): Promise<SyncResult> {
  const res: SyncResult = { steps: 0, sleep: 0, weight: 0, period: 0 };
  if (isViewingPartner()) return res;
  const list = await readHealth(days);
  for (const d of list) {
    if (d.steps && d.steps > 0) {
      const cur = all('steps_days').find((r) => r.date === d.date);
      if (!cur || d.steps > cur.steps) {
        upsert('steps_days', { date: d.date, steps: d.steps }, (r) => r.date === d.date);
        res.steps++;
      }
    }
    if (d.sleep) {
      const cur = all('sleep_logs').find((r) => r.date === d.date);
      // Don't overwrite a night you logged yourself.
      if (!cur || cur.note === HEALTH_NOTE) {
        const next = { date: d.date, bed: d.sleep.bed, wake: d.sleep.wake, quality: cur?.quality ?? 3, nap_min: d.sleep.napMin || 0, note: HEALTH_NOTE };
        if (!cur || cur.bed !== next.bed || cur.wake !== next.wake || cur.nap_min !== next.nap_min) {
          upsert('sleep_logs', next, (r) => r.date === d.date);
          res.sleep++;
        }
      }
    }
    if (d.weightKg && d.weightKg > 0 && !all('bodyweight_logs').some((r) => r.date === d.date)) {
      upsert('bodyweight_logs', { date: d.date, weight_kg: d.weightKg }, (r) => r.date === d.date);
      res.weight++;
    }
    if (d.period && !all('period_days').some((r) => r.date === d.date)) {
      upsert('period_days', { date: d.date, flow: 2, source: 'health' }, (r) => r.date === d.date);
      res.period++;
    }
  }
  try {
    localStorage.setItem(LAST_KEY, String(Date.now()));
  } catch {
    /* fine */
  }
  for (const t of ['steps_days', 'sleep_logs', 'bodyweight_logs', 'period_days']) void queryClient.invalidateQueries({ queryKey: ['t', t] });
  void queryClient.invalidateQueries({ queryKey: ['snap'] });
  return res;
}

/** Quietly sync when the app opens or comes back, at most every 20 minutes. */
export function useAutoHealthSync(): void {
  useEffect(() => {
    const run = () => {
      if (healthStatus() !== 'granted' && healthStatus() !== 'partial') return;
      if (Date.now() - lastHealthSync() < 20 * 60_000) return;
      void syncHealth(3).catch(() => undefined);
    };
    const id = window.setTimeout(run, 4000);
    window.addEventListener('btresume', run);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('btresume', run);
    };
  }, []);
}
