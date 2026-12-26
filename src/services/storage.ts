import {
  ActivityEvent,
  AppSettings,
  DEFAULT_SETTINGS,
  DailyPostureStats,
  FallAlertRecord,
  getLocalDateKey,
} from "../types/monitoring";

const DB_NAME = "vigilantai_db";
const DB_VERSION = 1;
const STORE_ACTIVITIES = "activities";
const STORE_ALERTS = "alerts";
const STORE_DAILY = "daily_stats";

const SETTINGS_KEY = "vigilantai_settings_v1";
const FALLBACK_ACTIVITIES_KEY = "vigilantai_activities_v1";
const FALLBACK_ALERTS_KEY = "vigilantai_alerts_v1";
const FALLBACK_DAILY_KEY = "vigilantai_daily_v1";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_ACTIVITIES)) {
          const store = db.createObjectStore(STORE_ACTIVITIES, { keyPath: "id" });
          store.createIndex("timestamp", "timestamp", { unique: false });
          store.createIndex("dateKey", "dateKey", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_ALERTS)) {
          const store = db.createObjectStore(STORE_ALERTS, { keyPath: "id" });
          store.createIndex("timestamp", "timestamp", { unique: false });
          store.createIndex("dateKey", "dateKey", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_DAILY)) {
          db.createObjectStore(STORE_DAILY, { keyPath: "dateKey" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or private mode; ignore gracefully
  }
}

export function loadSettings(): AppSettings {
  const saved = readLocalJson<Partial<AppSettings>>(SETTINGS_KEY, {});
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
  };
}

export function saveSettings(settings: AppSettings): void {
  writeLocalJson(SETTINGS_KEY, settings);
}

export async function loadActivities(): Promise<ActivityEvent[]> {
  const db = await openDatabase();
  if (!db) {
    return readLocalJson<ActivityEvent[]>(FALLBACK_ACTIVITIES_KEY, []).sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ACTIVITIES, "readonly");
      const req = tx.objectStore(STORE_ACTIVITIES).getAll();
      req.onsuccess = () => {
        const rows = (req.result as ActivityEvent[]) || [];
        rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        resolve(rows);
      };
      req.onerror = () => resolve(readLocalJson<ActivityEvent[]>(FALLBACK_ACTIVITIES_KEY, []));
    } catch {
      resolve([]);
    }
  });
}

export async function saveActivity(event: ActivityEvent): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    const current = readLocalJson<ActivityEvent[]>(FALLBACK_ACTIVITIES_KEY, []);
    writeLocalJson(FALLBACK_ACTIVITIES_KEY, [event, ...current].slice(0, 1000));
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_ACTIVITIES, "readwrite");
      tx.objectStore(STORE_ACTIVITIES).put(event);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadAlerts(): Promise<FallAlertRecord[]> {
  const db = await openDatabase();
  if (!db) {
    return readLocalJson<FallAlertRecord[]>(FALLBACK_ALERTS_KEY, []).sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ALERTS, "readonly");
      const req = tx.objectStore(STORE_ALERTS).getAll();
      req.onsuccess = () => {
        const rows = (req.result as FallAlertRecord[]) || [];
        rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        resolve(rows);
      };
      req.onerror = () => resolve(readLocalJson<FallAlertRecord[]>(FALLBACK_ALERTS_KEY, []));
    } catch {
      resolve([]);
    }
  });
}

export async function saveAlert(alert: FallAlertRecord): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    const current = readLocalJson<FallAlertRecord[]>(FALLBACK_ALERTS_KEY, []);
    const idx = current.findIndex((a) => a.id === alert.id);
    if (idx >= 0) current[idx] = alert;
    else current.unshift(alert);
    writeLocalJson(FALLBACK_ALERTS_KEY, current.slice(0, 500));
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_ALERTS, "readwrite");
      tx.objectStore(STORE_ALERTS).put(alert);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadDailyStats(): Promise<DailyPostureStats[]> {
  const db = await openDatabase();
  if (!db) {
    return readLocalJson<DailyPostureStats[]>(FALLBACK_DAILY_KEY, []).sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DAILY, "readonly");
      const req = tx.objectStore(STORE_DAILY).getAll();
      req.onsuccess = () => {
        const rows = (req.result as DailyPostureStats[]) || [];
        rows.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
        resolve(rows);
      };
      req.onerror = () => resolve(readLocalJson<DailyPostureStats[]>(FALLBACK_DAILY_KEY, []));
    } catch {
      resolve([]);
    }
  });
}

export async function saveDailyStats(stats: DailyPostureStats): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    const current = readLocalJson<DailyPostureStats[]>(FALLBACK_DAILY_KEY, []);
    const idx = current.findIndex((d) => d.dateKey === stats.dateKey);
    if (idx >= 0) current[idx] = stats;
    else current.push(stats);
    writeLocalJson(FALLBACK_DAILY_KEY, current);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_DAILY, "readwrite");
      tx.objectStore(STORE_DAILY).put(stats);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function createEmptyDailyStats(dateKey: string = getLocalDateKey()): DailyPostureStats {
  return {
    dateKey,
    monitoringSeconds: 0,
    standingSeconds: 0,
    sittingSeconds: 0,
    walkingSeconds: 0,
    lyingSeconds: 0,
    fallAlertCount: 0,
  };
}

export async function clearAllMonitoringData(): Promise<void> {
  try {
    window.localStorage.removeItem(FALLBACK_ACTIVITIES_KEY);
    window.localStorage.removeItem(FALLBACK_ALERTS_KEY);
    window.localStorage.removeItem(FALLBACK_DAILY_KEY);
  } catch {
    // ignore
  }
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_ACTIVITIES, STORE_ALERTS, STORE_DAILY], "readwrite");
      tx.objectStore(STORE_ACTIVITIES).clear();
      tx.objectStore(STORE_ALERTS).clear();
      tx.objectStore(STORE_DAILY).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function exportHistoryAsCsv(events: ActivityEvent[], alerts: FallAlertRecord[]): string {
  const header = [
    "Record Type",
    "Timestamp",
    "From Posture",
    "To Posture",
    "Duration (s)",
    "Confidence (%)",
    "Status / Note",
  ].join(",");

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const rows: string[] = [];
  for (const a of alerts) {
    rows.push(
      [
        "POSSIBLE_FALL_ALERT",
        a.timestamp,
        a.fromPosture,
        a.toPosture,
        a.lyingDurationSeconds.toFixed(1),
        String(Math.round(a.confidence * 100)),
        escapeCsv(`Status: ${a.status}${a.aiSummary ? " | AI Summary: " + a.aiSummary : ""}`),
      ].join(",")
    );
  }
  for (const e of events) {
    rows.push(
      [
        e.eventType.toUpperCase(),
        e.timestamp,
        e.fromPosture ?? "",
        e.toPosture ?? "",
        e.durationSeconds !== undefined ? e.durationSeconds.toFixed(1) : "",
        e.confidence !== undefined ? String(Math.round(e.confidence * 100)) : "",
        escapeCsv(e.note),
      ].join(",")
    );
  }
  return [header, ...rows].join("\n");
}
