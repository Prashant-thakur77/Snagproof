// Live device state the router reads: connectivity, battery and Remote Config, plus debug overrides.
import { RC_DEFAULTS } from '../firebase/rcDefaults';
import type { Connectivity } from './router';

interface DeviceState {
  connectivity: Connectivity;
  batteryPct: number;
  rc: Record<string, string>;
  /** Debug switch: behave as if there were no signal (the app also blocks its own cloud calls). */
  simulateOffline: boolean;
  /** Private site: keep the words of a walk on this device (router rule 5). */
  privateSite: boolean;
}

const state: DeviceState = {
  connectivity: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online',
  batteryPct: 100,
  rc: Object.fromEntries(Object.entries(RC_DEFAULTS).map(([k, v]) => [k, String(v)])),
  simulateOffline: false,
  privateSite: (() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('snagproof.privateSite') === '1';
    } catch {
      return false;
    }
  })(),
};

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function deviceState(): DeviceState {
  return {
    ...state,
    connectivity: state.simulateOffline ? 'offline' : state.connectivity,
  };
}

export function subscribeDevice(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setRemoteConfig(values: Record<string, string>) {
  state.rc = { ...state.rc, ...values };
  emit();
}

export function setOverride(key: 'router_force_cloud' | 'router_force_on_device', on: boolean) {
  state.rc = { ...state.rc, [key]: on ? 'true' : 'false' };
  if (on) state.rc[key === 'router_force_cloud' ? 'router_force_on_device' : 'router_force_cloud'] = 'false';
  emit();
}

export function setPrivateSite(on: boolean) {
  state.privateSite = on;
  try {
    localStorage.setItem('snagproof.privateSite', on ? '1' : '0');
  } catch {
    /* ignore */
  }
  emit();
}

export function setSimulateOffline(on: boolean) {
  state.simulateOffline = on;
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    state.connectivity = 'online';
    emit();
  });
  window.addEventListener('offline', () => {
    state.connectivity = 'offline';
    emit();
  });
  const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; addEventListener: (e: string, f: () => void) => void }> };
  nav.getBattery?.()
    .then((b) => {
      const update = () => {
        state.batteryPct = Math.round(b.level * 100);
        emit();
      };
      update();
      b.addEventListener('levelchange', update);
    })
    .catch(() => {});
}
