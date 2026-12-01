import { getAuthChannel } from "@/webapp/api/storage";
import { ApiClientError } from "@/webapp/types/api";

const LOCK_NAME = "futbol-digibyte-auth-refresh";
const UNLOCK_MESSAGE = "AUTH_UNLOCKED";
const LEASE_MS = 60_000;
const BROADCAST_WAIT_MS = 60;

let queue: Promise<unknown> = Promise.resolve();
let database: Promise<IDBDatabase> | undefined;

function openLockDatabase(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(LOCK_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("locks");
    request.onsuccess = () => {
      const connection = request.result;
      connection.onversionchange = () => {
        connection.close();
        database = undefined;
      };
      resolve(connection);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("IndexedDB bloqueado"));
  });
  return database;
}

function updateLease(db: IDBDatabase, release?: number): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("locks", "readwrite");
    const store = transaction.objectStore("locks");
    const read = store.get(LOCK_NAME);
    let acquired: number | undefined;
    read.onsuccess = () => {
      const lease = read.result as number | undefined;
      if (release !== undefined) {
        if (lease === release) {
          store.delete(LOCK_NAME);
        }
      } else if (lease === undefined || lease <= Date.now()) {
        acquired = Date.now() + LEASE_MS;
        store.put(acquired, LOCK_NAME);
      }
    };
    transaction.oncomplete = () => resolve(acquired);
    transaction.onabort = () => reject(transaction.error);
  });
}

function waitForUnlock(channel: BroadcastChannel | null): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      channel?.removeEventListener("message", onMessage);
      resolve();
    };
    const onMessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === UNLOCK_MESSAGE) {
        finish();
      }
    };
    const timer = setTimeout(finish, 500);
    channel?.addEventListener("message", onMessage);
  });
}

function lockUnavailable(): ApiClientError {
  return new ApiClientError({
    status: 0,
    code: "AUTH_LOCK_UNAVAILABLE",
    message: "No se pudo coordinar la sesión entre pestañas. Intenta nuevamente.",
  });
}

async function withLanLock<T>(action: (deadline: number) => Promise<T>): Promise<T> {
  const channel = getAuthChannel();
  let db: IDBDatabase;
  let lease: number | undefined;
  try {
    db = await openLockDatabase();
    const deadline = Date.now() + LEASE_MS + 1_000;
    do {
      lease = await updateLease(db);
      if (lease !== undefined) {
        break;
      }
      await waitForUnlock(channel);
    } while (Date.now() < deadline);
    if (lease === undefined) {
      throw new Error("Tiempo de espera del bloqueo agotado");
    }
  } catch {
    throw lockUnavailable();
  }

  try {
    return await action(lease);
  } finally {
    try {
      await updateLease(db, lease);
    } catch {
      // Si falla la liberación, el bloqueo caduca por sí solo.
    }
    channel?.postMessage({ type: UNLOCK_MESSAGE });
  }
}

export function withSessionLock<T>(action: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const channel = getAuthChannel();
    const synchronized = async (deadline?: number) => {
      // Permite procesar una actualización emitida justo antes de liberar el lock.
      if (channel) {
        await new Promise((resolve) => setTimeout(resolve, BROADCAST_WAIT_MS));
      }
      if (deadline !== undefined && Date.now() >= deadline) {
        throw lockUnavailable();
      }
      return action();
    };
    const locks =
      typeof navigator !== "undefined" && "locks" in navigator
        ? navigator.locks
        : undefined;
    if (locks) {
      return await locks.request(LOCK_NAME, () => synchronized());
    }
    return await withLanLock(synchronized);
  });
  queue = run.catch(() => undefined);
  return run;
}
