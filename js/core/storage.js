/**
 * ============================================================================
 * Spendly - Capa de almacenamiento IndexedDB asíncrona
 * ES Module — async IndexedDB with localStorage fallback
 * ============================================================================
 */

"use strict";

import { STORAGE_KEY, sanitizeState, DATA_VERSION } from "./state.js";

const DB_NAME = "spendly-db";
const STORE_NAME = "state";
const KEY = "main";
const VERSION = 1;

let dbPromise = null;

/** Opens (or reuses) the IndexedDB database connection. Returns Promise<IDBDatabase>. */
function openDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      dbPromise = null;
      return reject(new Error("IndexedDB not available"));
    }
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = (event) => {
      const db = event.target.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = (event) => {
      dbPromise = null;
      reject(event.target.error);
    };
  });

  return dbPromise;
}

/**
 * Loads state from IndexedDB.
 * @returns {Promise<object|null>} The stored state object (without the `key` field), or null.
 */
export async function loadFromDB() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(KEY);
      req.onsuccess = (event) => {
        const record = event.target.result;
        if (!record) return resolve(null);
        const { key: _key, ...stateObj } = record;
        resolve(stateObj);
      };
      req.onerror = (event) => reject(event.target.error);
    });
  } catch (err) {
    console.warn("loadFromDB error:", err);
    return null;
  }
}

/**
 * Saves the state object to IndexedDB.
 * On error, falls back to localStorage.
 * @param {object} stateObj
 * @returns {Promise<boolean>}
 */
export async function saveToDB(stateObj) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put({ key: KEY, ...stateObj });
      req.onsuccess = () => resolve();
      req.onerror = (event) => reject(event.target.error);
    });
    return true;
  } catch (err) {
    console.warn("saveToDB error — falling back to localStorage:", err);
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stateObj));
      }
    } catch (lsErr) {
      console.error("localStorage fallback also failed:", lsErr);
    }
    return false;
  }
}

/**
 * Migrates data from localStorage to IndexedDB (idempotent).
 * If localStorage has 'gastos-v1' AND IDB doesn't have KEY yet → copies to IDB, removes from localStorage.
 */
export async function migrateFromLocalStorage() {
  if (typeof localStorage === "undefined") return;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return; // nothing to migrate

  // Check if IDB already has data
  const existing = await loadFromDB();
  if (existing !== null) return; // already migrated

  // Parse and write to IDB
  try {
    const parsed = JSON.parse(raw);
    const saved = await saveToDB(parsed);
    if (saved) {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch (err) {
    console.warn("migrateFromLocalStorage error:", err);
  }
}

/**
 * Initialises storage: opens IDB, migrates from localStorage if needed,
 * loads the persisted state into State via applyState.
 * @param {object} State - mutable state singleton
 * @param {function} applyState - function(sanitized) that mutates State
 * @returns {Promise<{dropped: number}|null>}
 */
export async function initStorage(State, applyState) {
  try {
    await migrateFromLocalStorage();
    const stored = await loadFromDB();
    if (stored) {
      const prevVersion = Number(stored.version) || 1;
      const clean = sanitizeState(stored);
      applyState(clean);
      if (prevVersion < DATA_VERSION || clean.dropped > 0) {
        await saveToDB(State);
      }
      return { dropped: clean.dropped, migrated: prevVersion < DATA_VERSION };
    }
    return null;
  } catch (err) {
    console.warn("initStorage error:", err);
    return null;
  }
}
