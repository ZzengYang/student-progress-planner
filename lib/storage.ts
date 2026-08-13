import { AppData, emptyData } from "./types";

const DB_NAME = "student-progress-planner";
const STORE = "app-data";
const KEY = "current";

let databasePromise: Promise<IDBDatabase> | null = null;
let mutationQueue: Promise<void> = Promise.resolve();
let lastKnownUpdatedAt: string | null = null;

function cloneData(data: AppData): AppData {
  return typeof structuredClone === "function"
    ? structuredClone(data)
    : JSON.parse(JSON.stringify(data));
}

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        databasePromise = null;
      };
      resolve(request.result);
    };
    request.onerror = () => {
      databasePromise = null;
      reject(request.error ?? new Error("无法打开本地数据库"));
    };
    request.onblocked = () => {
      databasePromise = null;
      reject(new Error("本地数据库正在被其他页面占用"));
    };
  });
  return databasePromise;
}

function enqueueMutation(operation: () => Promise<void>): Promise<void> {
  const result = mutationQueue.catch(() => undefined).then(operation);
  mutationQueue = result;
  return result;
}

export async function loadData(): Promise<AppData> {
  if (typeof window === "undefined") return emptyData();
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readonly");
    const request = transaction.objectStore(STORE).get(KEY);
    request.onsuccess = () => {
      const fallback = emptyData();
      const stored = request.result as AppData | undefined;
      lastKnownUpdatedAt = stored?.updatedAt || null;
      const storedRecommendation = stored?.recommendation;
      const recommendation = storedRecommendation
        ? {
            ...fallback.recommendation,
            ...storedRecommendation,
            method: storedRecommendation.generatedCore
              ? (storedRecommendation.method ??
                storedRecommendation.generatedCore.method)
              : null,
          }
        : fallback.recommendation;
      resolve(
        stored
          ? {
              ...fallback,
              ...stored,
              recommendation,
            }
          : fallback,
      );
    };
    request.onerror = () =>
      reject(request.error ?? new Error("读取本地数据失败"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("读取本地数据被中止"));
  });
}

export function saveData(data: AppData): Promise<void> {
  // Snapshot immediately. A later React update must never mutate or overtake
  // the payload currently waiting to be written.
  const snapshot = cloneData(data);
  snapshot.updatedAt = new Date().toISOString();
  return enqueueMutation(async () => {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      const read = store.get(KEY);
      let conflict: Error | null = null;
      read.onsuccess = () => {
        const current = read.result as AppData | undefined;
        const currentUpdatedAt = current?.updatedAt || null;
        if (currentUpdatedAt !== lastKnownUpdatedAt) {
          conflict = new Error(
            "检测到另一个页面已更新本地数据 当前页面已停止覆盖 请刷新后继续",
          );
          transaction.abort();
          return;
        }
        store.put(snapshot, KEY);
      };
      read.onerror = () => {
        conflict = read.error ?? new Error("保存前校验本地数据失败");
        transaction.abort();
      };
      transaction.oncomplete = () => {
        lastKnownUpdatedAt = snapshot.updatedAt;
        resolve();
      };
      transaction.onerror = () =>
        reject(conflict ?? transaction.error ?? new Error("保存本地数据失败"));
      transaction.onabort = () =>
        reject(
          conflict ?? transaction.error ?? new Error("保存本地数据被中止"),
        );
    });
  });
}

export function clearData(): Promise<void> {
  // Deletion is queued behind existing writes so an older pending save cannot
  // resurrect data after the user explicitly clears it.
  return enqueueMutation(async () => {
    const database = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      const read = store.get(KEY);
      let conflict: Error | null = null;
      read.onsuccess = () => {
        const current = read.result as AppData | undefined;
        if ((current?.updatedAt || null) !== lastKnownUpdatedAt) {
          conflict = new Error(
            "检测到另一个页面已更新本地数据 请刷新后再执行清除",
          );
          transaction.abort();
          return;
        }
        store.delete(KEY);
      };
      read.onerror = () => {
        conflict = read.error ?? new Error("清除前校验本地数据失败");
        transaction.abort();
      };
      transaction.oncomplete = () => {
        lastKnownUpdatedAt = null;
        resolve();
      };
      transaction.onerror = () =>
        reject(conflict ?? transaction.error ?? new Error("清除本地数据失败"));
      transaction.onabort = () =>
        reject(
          conflict ?? transaction.error ?? new Error("清除本地数据被中止"),
        );
    });
  });
}
