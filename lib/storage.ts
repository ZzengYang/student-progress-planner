import { AppData, emptyData } from "./types";

const DB_NAME = "student-progress-planner";
const STORE = "app-data";
const KEY = "current";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadData(): Promise<AppData> {
  if (typeof window === "undefined") return emptyData();
  try {
    const database = await openDatabase();
    return await new Promise((resolve, reject) => {
      const request = database
        .transaction(STORE, "readonly")
        .objectStore(STORE)
        .get(KEY);
      request.onsuccess = () => {
        const fallback = emptyData();
        const stored = request.result as AppData | undefined;
        const storedRecommendation = stored?.recommendation;
        const recommendation = storedRecommendation
          ? {
              ...fallback.recommendation,
              ...storedRecommendation,
              // Earlier versions silently defaulted an empty calculator to
              // percentage mode. Before the first formal result, always ask
              // for an explicit choice; an existing formal result keeps its
              // recorded calculation method.
              method: storedRecommendation.generatedCore
                ? storedRecommendation.method ??
                  storedRecommendation.generatedCore.method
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
      request.onerror = () => reject(request.error);
    });
  } catch {
    return emptyData();
  }
}

export async function saveData(data: AppData) {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction
      .objectStore(STORE)
      .put({ ...data, updatedAt: new Date().toISOString() }, KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function clearData() {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).delete(KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}
