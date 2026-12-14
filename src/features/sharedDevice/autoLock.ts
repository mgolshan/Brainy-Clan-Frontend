import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/**
 * Auto-lock on a shared device: back to the "Who's playing?" picker after `minutes` without a
 * touch, or when the app comes back from the background after being away that long. Never in the
 * middle of a timed answer submit (`holdAutoLock`) or another pending request (`isBusy`): the
 * lock then waits until it is done. An interrupted game can be continued later ("Continue").
 *
 * Family round on screen (`useAutoLockStretch`): the players pass the device around and the next
 * one may take a while to get ready, so the idle lock waits `ROUND_IDLE_FACTOR` times longer
 * (3 × 5 min = 15 min by default) instead of never: a forgotten round still goes back to the
 * picker. Leaving the app (background) keeps the normal time: that is not passing the device. The
 * starter continues the round later ("Continue the family round").
 */

/** When the last touch happened (module state: one app, one clock). */
let lastActivity = Date.now();
let holds = 0;

/** A touch (or other activity) right now: restarts the idle clock. */
export function noteActivity(now: number = Date.now()): void {
  lastActivity = now;
}

export function lastActivityAt(): number {
  return lastActivity;
}

/**
 * Keep the device from auto-locking while something must finish (an answer being scored).
 * Returns the release function (safe to call twice); releasing counts as activity.
 */
export function holdAutoLock(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
    noteActivity();
  };
}

export function isAutoLockHeld(): boolean {
  return holds > 0;
}

/** True when `minutes` of idle time have passed between `since` and `now`. */
export function idleExpired(since: number, now: number, minutes: number): boolean {
  return now - since >= minutes * 60_000;
}

/** While a family round is on screen, the idle lock waits this many times longer. */
export const ROUND_IDLE_FACTOR = 3;

let stretches = 0;
const stretchListeners = new Set<() => void>();

function notifyStretch() {
  stretchListeners.forEach((listener) => listener());
}

/**
 * Lengthen the idle time (× `ROUND_IDLE_FACTOR`) while something like a family round is on
 * screen. Returns the release function (safe to call twice).
 */
export function stretchAutoLock(): () => void {
  stretches += 1;
  notifyStretch();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    stretches = Math.max(0, stretches - 1);
    notifyStretch();
  };
}

export function isAutoLockStretched(): boolean {
  return stretches > 0;
}

/** Idle minutes in effect: the configured ones, × `ROUND_IDLE_FACTOR` while stretched. */
export function effectiveIdleMinutes(minutes: number, stretched: boolean = stretches > 0): number {
  return stretched ? minutes * ROUND_IDLE_FACTOR : minutes;
}

/** Keeps the idle lock stretched while `active` (a family round on screen). */
export function useAutoLockStretch(active: boolean): void {
  useEffect(() => (active ? stretchAutoLock() : undefined), [active]);
}

/** Re-check this often while a hold or a pending request delays the lock. */
export const BUSY_RETRY_MS = 5_000;

export interface AutoLockOptions {
  /** On a shared device with a signed-in member. */
  enabled: boolean;
  /** Idle minutes (policy `shared_devices.auto_lock_minutes`, else the picker's). */
  minutes: number;
  /** Sign the member out (back to the picker). Called once per lock. */
  onLock: () => void;
  /** Something must not be interrupted right now (e.g. pending mutations). */
  isBusy?: () => boolean;
}

/** Runs the idle timer and the background check while `enabled`. */
export function useAutoLock({ enabled, minutes, onLock, isBusy }: AutoLockOptions): void {
  const lockRef = useRef(onLock);
  const busyRef = useRef(isBusy);
  useEffect(() => {
    lockRef.current = onLock;
    busyRef.current = isBusy;
  });

  useEffect(() => {
    if (!enabled || !(minutes > 0)) return;
    noteActivity();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let backgroundAt: number | null = null;
    let locked = false;

    const lock = () => {
      if (locked) return;
      if (holds > 0 || busyRef.current?.()) {
        clearTimeout(timer);
        timer = setTimeout(check, BUSY_RETRY_MS);
        return;
      }
      locked = true;
      clearTimeout(timer);
      lockRef.current();
    };

    function check() {
      if (locked) return;
      const now = Date.now();
      const idle = effectiveIdleMinutes(minutes);
      if (idleExpired(lastActivity, now, idle)) {
        lock();
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(check, Math.max(1_000, lastActivity + idle * 60_000 - now));
    }

    const onChange = (status: AppStateStatus) => {
      if (status === 'background' || status === 'inactive') {
        if (backgroundAt === null) backgroundAt = Date.now();
        return;
      }
      if (status !== 'active') return;
      const since = backgroundAt;
      backgroundAt = null;
      // Away from the app: the normal idle time, also during a family round.
      if (since !== null && idleExpired(since, Date.now(), minutes)) lock();
      else check();
    };

    check();
    const sub = AppState.addEventListener('change', onChange);
    // A round opening or closing changes the idle time: reschedule.
    stretchListeners.add(check);
    return () => {
      clearTimeout(timer);
      sub.remove();
      stretchListeners.delete(check);
    };
  }, [enabled, minutes]);
}
