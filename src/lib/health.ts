/**
 * Health Connect (Android app only): sleep (with stages and heart rate), weight and period
 * days shared there by Samsung Health, Huawei Health (through Health Sync) and other apps flow into the app's own entries, so they show everywhere (and to
 * your partner) as if you'd typed them in. Your own entries always win over imported ones.
 */
import { BACKGROUND } from './background';
import { stageSleep } from './life';
import { useEffect } from 'react';
import { all, currentNamespace, isViewingPartner, readKey, remove, upsert, writeKey } from './localDb';
import { queryClient } from './queryClient';
import type { SleepLog } from '@/types/db';

export type HealthStatus = 'web' | 'unsupported' | 'none' | 'partial' | 'granted';

interface HealthBridge {
  healthStatus?: () => string;
  healthConnect?: () => void;
  healthRead?: (days: number) => void;
  healthSettings?: () => void;
}
interface HealthDay {
  date: string;
  sleep?: {
    bed: string;
    wake: string;
    minutes: number;
    napMin: number;
    asleep?: number;
    awake?: number;
    wakeups?: number;
    stages?: [number, number, number][];
    hr?: { avg: number; min: number; max: number };
    app?: string;
  };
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
const lastKey = () => `fit.health.last.${currentNamespace() ?? 'local'}`;
/**
 * Health Connect holds this PHONE's health data (its owner's watch, sleep…). It's linked to the
 * account that connected it here, so if the other person signs in on this phone, their account
 * never receives this phone's data by mistake.
 */
// v2: links made before ownership was checked strictly are dropped; each phone's owner confirms once.
const OWNER_KEY = 'fit.health.owner.v2';
export function healthOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}
function setHealthOwner(uid: string) {
  try {
    localStorage.setItem(OWNER_KEY, uid);
  } catch {
    /* fine */
  }
}
/** This phone's health data is confirmed as belonging to the account signed in now. */
export function isMyHealth(): boolean {
  const me = currentNamespace();
  return Boolean(me) && healthOwner() === me;
}
/** Link this phone's Health Connect to the account signed in now. */
export function claimHealth(): void {
  const me = currentNamespace();
  if (me) setHealthOwner(me);
}

export function healthStatus(): HealthStatus {
  const b = bridge();
  if (!b) return 'web';
  const s = b.healthStatus!();
  return s === 'granted' || s === 'partial' || s === 'none' ? s : 'unsupported';
}

export function connectHealth(): Promise<HealthStatus> {
  const b = bridge();
  if (!b?.healthConnect) return Promise.resolve(healthStatus());
  claimHealth();
  return new Promise((resolve) => {
    w.__btHealthPerm = () => resolve(healthStatus());
    b.healthConnect!();
  });
}

export function openHealthSettings(): void {
  bridge()?.healthSettings?.();
}

// The phone answers through one callback, so only one read can be in flight: overlapping callers
// (the automatic sync and "Sync now") share it, or wait for it when they need more days.
let inFlight: { days: number; promise: Promise<HealthDay[]> } | null = null;

export function readHealth(days: number): Promise<HealthDay[]> {
  if (inFlight) {
    if (inFlight.days >= days) return inFlight.promise;
    return inFlight.promise.catch(() => []).then(() => readHealth(days));
  }
  const promise = readOnce(days).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  inFlight = { days, promise };
  return promise;
}

function readOnce(days: number): Promise<HealthDay[]> {
  const b = bridge();
  if (!b?.healthRead) return Promise.reject(new Error('Health Connect is only in the Android app'));
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Health Connect didn’t answer')), 45_000);
    w.__btHealthData = (json) => {
      window.clearTimeout(timer);
      try {
        const r = JSON.parse(json) as { ok: boolean; days?: HealthDay[]; apps?: string[]; error?: string };
        if (r.ok) {
          if (r.apps) writeKey('health_apps', JSON.stringify(r.apps.filter((a) => a && a !== '?')));
          resolve(r.days ?? []);
        }
        else reject(new Error(r.error || 'Health Connect failed'));
      } catch (e) {
        reject(e);
      }
    };
    b.healthRead!(days);
  });
}

/** The apps whose data came in on the last sync (e.g. Samsung Health). */
export function healthApps(): string[] {
  try {
    return JSON.parse(readKey('health_apps') ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** A night that came from Health Connect (older ones were marked in the note). */
export const fromHealth = (l: SleepLog) => l.source === 'health' || l.note === HEALTH_NOTE;

export function lastHealthSync(): number {
  try {
    return Number(localStorage.getItem(lastKey()) ?? 0);
  } catch {
    return 0;
  }
}

export interface SyncResult {
  sleep: number;
  weight: number;
  period: number;
}

const strip = (l: SleepLog) => {
  const o: Record<string, unknown> = { ...l };
  delete o.by;
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return Object.keys(o)
    .sort()
    .map((k) => [k, o[k]]);
};

/** Bring the last `days` days in from Health Connect. */
export async function syncHealth(days = 14): Promise<SyncResult> {
  const res: SyncResult = { sleep: 0, weight: 0, period: 0 };
  if (isViewingPartner()) return res;
  if (!isMyHealth()) throw new Error('This phone’s Health Connect is linked to the other account.');
  claimHealth();
  const list = await readHealth(days);
  for (const d of list) {
    if (d.sleep) {
      const cur = all('sleep_logs').find((r) => r.date === d.date);
      // Don't overwrite a night you logged yourself (your rating and note are kept).
      if (!cur || fromHealth(cur)) {
        const s = d.sleep;
        const next: SleepLog = {
          date: d.date,
          bed: s.bed,
          wake: s.wake,
          quality: cur?.quality ?? 0,
          nap_min: Math.round(s.napMin || 0),
          note: cur && cur.note !== HEALTH_NOTE ? cur.note : '',
          source: 'health',
          // Stages come rounded down one by one: rebuild them so the totals match the watch app.
          asleep_min: stageSleep({ bed: s.bed, wake: s.wake, stages: s.stages })?.asleep ?? (s.asleep || undefined),
          awake_min: stageSleep({ bed: s.bed, wake: s.wake, stages: s.stages })?.awake ?? s.awake ?? undefined,
          wakeups: s.wakeups ?? undefined,
          stages: s.stages?.length ? s.stages : undefined,
          hr: s.hr,
          app: s.app,
        };
        if (!cur || JSON.stringify(strip(cur)) !== JSON.stringify(strip(next))) {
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
    localStorage.setItem(lastKey(), String(Date.now()));
  } catch {
    /* fine */
  }
  for (const t of ['sleep_logs', 'bodyweight_logs', 'period_days']) void queryClient.invalidateQueries({ queryKey: ['t', t] });
  void queryClient.invalidateQueries({ queryKey: ['bodyweight'] }); // the weight charts keep their own copy
  void queryClient.invalidateQueries({ queryKey: ['snap'] });
  return res;
}

/**
 * One-time fix (Dec 2026): before phones were linked to their owner, Mustafa's phone synced his
 * sleep into Bana's account while he was signed in as her. She has never used Health Connect, so
 * everything marked as imported in her account is his: remove it, once.
 */
const WRONG_SYNC_ACCOUNT = 'e2acaea7-c300-4031-8ebd-72080d4e876c';
function cleanWrongSyncOnce(): void {
  if (currentNamespace() !== WRONG_SYNC_ACCOUNT || isViewingPartner() || readKey('fix_wrong_health_sync')) return;
  // Once she links Health Connect herself, imported entries are hers: never touch them.
  if (isMyHealth()) return writeKey('fix_wrong_health_sync', '1');
  const wrong = all('sleep_logs').some((r) => r.note === HEALTH_NOTE) || all('period_days').some((r) => r.source === 'health');
  if (!wrong) return; // not downloaded here yet (or already clean): look again next time
  remove('sleep_logs', (r) => fromHealth(r));
  remove('period_days', (r) => r.source === 'health');
  writeKey('fix_wrong_health_sync', '1');
  for (const t of ['sleep_logs', 'period_days']) void queryClient.invalidateQueries({ queryKey: ['t', t] });
}

/** Quietly sync when the app opens or comes back, at most every 20 minutes. */
export function useAutoHealthSync(): void {
  useEffect(() => {
    if (BACKGROUND) return;
    // Wait until the account's data is on the phone before tidying it.
    const fix = window.setTimeout(cleanWrongSyncOnce, 8000);
    const run = () => {
      if (healthStatus() !== 'granted' && healthStatus() !== 'partial') return;
      if (!isMyHealth()) return; // someone else's phone: never pull its data into this account
      if (Date.now() - lastHealthSync() < 20 * 60_000) return;
      void syncHealth(7).catch(() => undefined);
    };
    const id = window.setTimeout(run, 4000);
    window.addEventListener('btresume', run);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(fix);
      window.removeEventListener('btresume', run);
    };
  }, []);
}
