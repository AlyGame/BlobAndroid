import { useEffect, useState } from 'react';

const MAX_SCANS_PER_MINUTE = 10;
const WINDOW_MS = 60_000;
const COOLDOWN_MS = 300_000; // 5 minute cooldown matching BlobIOS ScanRateLimiter

const TIMESTAMPS_KEY = 'blob.scanRateLimiter.timestamps';
const COOLDOWN_KEY = 'blob.scanRateLimiter.cooldownUntil';

type Listener = () => void;

class ScanRateLimiterService {
  private cooldownUntil: number | null = null;
  private scanTimestamps: number[] = [];
  private listeners = new Set<Listener>();
  private intervalId: number | null = null;

  constructor() {
    this.loadPersistedState();
    this.updateCooldownState();
    this.startTimerIfNeeded();
  }

  private loadPersistedState(): void {
    if (typeof window === 'undefined') return;
    try {
      const savedLock = window.localStorage.getItem(COOLDOWN_KEY);
      if (savedLock) {
        const ts = Number(savedLock);
        if (Number.isFinite(ts) && ts > Date.now()) {
          this.cooldownUntil = ts;
        } else {
          window.localStorage.removeItem(COOLDOWN_KEY);
        }
      }

      const savedTimes = window.localStorage.getItem(TIMESTAMPS_KEY);
      if (savedTimes) {
        const parsed = JSON.parse(savedTimes);
        if (Array.isArray(parsed)) {
          const cutoff = Date.now() - WINDOW_MS;
          this.scanTimestamps = parsed
            .map(Number)
            .filter((n) => Number.isFinite(n) && n >= cutoff);
        }
      }
    } catch {
      // Ignore storage failures
    }
  }

  private persistTimestamps(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TIMESTAMPS_KEY, JSON.stringify(this.scanTimestamps));
    } catch {
      // Ignore storage failures
    }
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  get remainingSeconds(): number {
    if (!this.cooldownUntil) return 0;
    const diff = Math.ceil((this.cooldownUntil - Date.now()) / 1000);
    return diff > 0 ? diff : 0;
  }

  get isLocked(): boolean {
    return this.remainingSeconds > 0;
  }

  get formattedRemainingTime(): string {
    const rem = this.remainingSeconds;
    const minutes = Math.floor(rem / 60);
    const seconds = rem % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')} min`;
  }

  canScan(): boolean {
    this.updateCooldownState();
    return !this.isLocked;
  }

  recordScan(): boolean {
    this.updateCooldownState();
    if (this.isLocked) {
      return false;
    }

    const now = Date.now();
    const cutoff = now - WINDOW_MS;
    this.scanTimestamps = this.scanTimestamps.filter((ts) => ts >= cutoff);
    this.scanTimestamps.push(now);
    this.persistTimestamps();

    if (this.scanTimestamps.length > MAX_SCANS_PER_MINUTE) {
      this.cooldownUntil = now + COOLDOWN_MS;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(COOLDOWN_KEY, String(this.cooldownUntil));
        } catch {
          // Ignore
        }
      }
      this.updateCooldownState();
      this.startTimerIfNeeded();
      return false;
    }

    this.emit();
    return true;
  }

  updateCooldownState(): void {
    if (this.cooldownUntil && this.cooldownUntil <= Date.now()) {
      this.cooldownUntil = null;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(COOLDOWN_KEY);
        } catch {
          // Ignore
        }
      }
      this.stopTimer();
    }
    this.emit();
  }

  private startTimerIfNeeded(): void {
    if (!this.isLocked || typeof window === 'undefined') return;
    if (this.intervalId !== null) return;
    this.intervalId = window.setInterval(() => {
      this.updateCooldownState();
    }, 1000);
  }

  private stopTimer(): void {
    if (this.intervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}

export const ScanRateLimiter = new ScanRateLimiterService();

export function useScanRateLimiter() {
  const [, setTick] = useState(0);

  useEffect(() => {
    ScanRateLimiter.updateCooldownState();
    return ScanRateLimiter.subscribe(() => {
      setTick((t) => t + 1);
    });
  }, []);

  return {
    isLocked: ScanRateLimiter.isLocked,
    remainingSeconds: ScanRateLimiter.remainingSeconds,
    formattedRemainingTime: ScanRateLimiter.formattedRemainingTime,
  };
}
