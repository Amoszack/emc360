import type { FieldSyncQueueItem, FieldSyncResultResponse } from '../types';

const DB_NAME = 'emc360_field_ops_db';
const DB_VERSION = 1;
const STORE_NAME = 'offline_field_queue';
const FALLBACK_LS_KEY = 'emc360_offline_field_queue_v1';

export interface QueuedFieldCapture extends FieldSyncQueueItem {
  label: string;
  projectTitle?: string;
  queuedAt: string;
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'clientCaptureId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function readFallbackQueue(): QueuedFieldCapture[] {
  try {
    const raw = localStorage.getItem(FALLBACK_LS_KEY);
    return raw ? (JSON.parse(raw) as QueuedFieldCapture[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackQueue(items: QueuedFieldCapture[]): void {
  try {
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export async function getOfflineQueue(): Promise<QueuedFieldCapture[]> {
  try {
    const db = await openQueueDb();
    return await new Promise<QueuedFieldCapture[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as QueuedFieldCapture[];
        list.sort((a, b) => String(b.queuedAt).localeCompare(String(a.queuedAt)));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readFallbackQueue();
  }
}

export async function enqueueOfflineCapture(item: Omit<QueuedFieldCapture, 'queuedAt'>): Promise<QueuedFieldCapture> {
  const entry: QueuedFieldCapture = {
    ...item,
    capturedAt: item.capturedAt || new Date().toISOString(),
    queuedAt: new Date().toISOString(),
  };

  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const current = readFallbackQueue().filter(i => i.clientCaptureId !== entry.clientCaptureId);
    writeFallbackQueue([entry, ...current]);
  }

  return entry;
}

export async function removeSyncedItems(clientCaptureIds: string[]): Promise<void> {
  if (clientCaptureIds.length === 0) return;
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of clientCaptureIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const idSet = new Set(clientCaptureIds);
    writeFallbackQueue(readFallbackQueue().filter(i => !idSet.has(i.clientCaptureId)));
  }
}

export async function syncPendingCaptures(
  syncFn: (items: FieldSyncQueueItem[]) => Promise<FieldSyncResultResponse>
): Promise<{
  attempted: number;
  syncedCount: number;
  duplicateSkippedCount: number;
  errorCount: number;
  remaining: QueuedFieldCapture[];
}> {
  const queue = await getOfflineQueue();
  if (queue.length === 0) {
    return { attempted: 0, syncedCount: 0, duplicateSkippedCount: 0, errorCount: 0, remaining: [] };
  }

  const payload: FieldSyncQueueItem[] = queue.map(q => ({
    clientCaptureId: q.clientCaptureId,
    captureType: q.captureType,
    capturedAt: q.capturedAt,
    payload: {
      ...q.payload,
      isOfflineSubmission: true,
      capturedAt: q.capturedAt,
    },
  }));

  const response = await syncFn(payload);
  const completedIds = (response.results || [])
    .filter(r => r.status === 'synced' || r.status === 'duplicate_skipped')
    .map(r => r.clientCaptureId);

  await removeSyncedItems(completedIds);
  const remaining = await getOfflineQueue();

  return {
    attempted: queue.length,
    syncedCount: response.syncedCount || 0,
    duplicateSkippedCount: response.duplicateSkippedCount || 0,
    errorCount: response.errorCount || 0,
    remaining,
  };
}

/**
 * Compress a smartphone photograph on-device to a crisp JPEG data URL
 * so mobile field submissions upload reliably on weak county cellular networks.
 */
export async function compressFieldPhoto(file: File, maxDimension = 1280, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read selected image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file selected.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
