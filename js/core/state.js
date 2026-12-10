/**
 * ============================================================================
 * Spendly - Gestión de Estado, Almacenamiento y Utilidades
 * ES Module — DATA_VERSION = 3 con Categorías Personalizables Dinámicas
 * ============================================================================
 */

"use strict";

// Categorías por defecto iniciales (versión 3)
export const DEFAULT_CATEGORIES = [
  { id: "comida",        name: "Comida",        icon: "🍔", color: "#f97316", budget: 0 },
  { id: "transporte",    name: "Transporte",    icon: "🚗", color: "#2563eb", budget: 0 },
  { id: "vivienda",      name: "Vivienda",      icon: "🏠", color: "#7c3aed", budget: 0 },
  { id: "ocio",          name: "Ocio",          icon: "🎮", color: "#db2777", budget: 0 },
  { id: "salud",         name: "Salud",         icon: "💊", color: "#059669", budget: 0 },
  { id: "compras",       name: "Compras",       icon: "🛍️", color: "#d97706", budget: 0 },
  { id: "suscripciones", name: "Suscripciones", icon: "📺", color: "#0891b2", budget: 0 },
  { id: "otros",         name: "Otros",         icon: "📦", color: "#64748b", budget: 0 }
];

// Compatibilidad retroactiva con módulos que lean CATS, COL o CAT_ICONS
export const CATS = DEFAULT_CATEGORIES.map((c) => [c.name, c.color, c.icon]);
export const COL = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.id, c.color]));
export const CAT_ICONS = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.id, c.icon]));

export const STORAGE_KEY = "gastos-v1";
export const DATA_VERSION = 3;
export const CURRENCIES = ["EUR", "USD", "MXN", "ARS", "COP", "CLP", "GBP", "UYU", "PEN"];

// Guard navigator para Node.js y entornos no-browser
export const LOCALE =
  (typeof navigator !== "undefined" && /^es(-|$)/i.test(navigator.language || ""))
    ? navigator.language
    : "es-ES";

// ---- Utilidades generales ----

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function pad(n) {
  return String(n).padStart(2, "0");
}

export function ymOf(d) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1);
}

export function today() {
  const d = new Date();
  return ymOf(d) + "-" + pad(d.getDate());
}

export function normalizeText(s) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function shiftMonth(monthStr, k) {
  const [y, mo] = monthStr.split("-").map(Number);
  return ymOf(new Date(y, mo - 1 + k, 1));
}

export function sumExpenses(expensesList) {
  return expensesList.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
}

export function detectDefaultCurrency() {
  const localeRegion = (
    (typeof navigator !== "undefined" ? navigator.language || "" : "").split("-")[1] || ""
  ).toUpperCase();
  const currencyMap = {
    AR: "ARS",
    MX: "MXN",
    CO: "COP",
    CL: "CLP",
    US: "USD",
    GB: "GBP",
    UY: "UYU",
    PE: "PEN",
    ES: "EUR"
  };
  return currencyMap[localeRegion] || "EUR";
}

export function formatCurrency(num, currencyCode) {
  try {
    return new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency: currencyCode || State.currency
    }).format(num);
  } catch (e) {
    return (Number(num) || 0).toFixed(2) + " " + (currencyCode || State.currency);
  }
}

export function parseAmount(raw) {
  let s = String(raw == null ? "" : raw).replace(/[^\d.,]/g, "");
  if (!/\d/.test(s)) return NaN;
  const count = (ch) => s.split(ch).length - 1;
  const lastSep = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  if (lastSep >= 0) {
    const sep = s[lastSep];
    const other = sep === "," ? "." : ",";
    const intPart = s.slice(0, lastSep).replace(/[.,]/g, "");
    const digitsAfter = s.length - lastSep - 1;
    const isThousands =
      count(sep) > 1 ||
      (digitsAfter === 3 && !s.includes(other) && intPart !== "" && intPart !== "0");
    s = isThousands ? s.replace(/[.,]/g, "") : (intPart || "0") + "." + s.slice(lastSep + 1);
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : NaN;
}

// ---- Estado Singleton (mutable) ----

export const State = {
  version: DATA_VERSION,
  categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
  expenses: [],
  budget: 0,
  currency: detectDefaultCurrency(),
  recurring: [],
  dismissed: []
};

// ---- Funciones auxiliares para categorías ----

/**
 * Obtiene la categoría por ID (o devuelve una neutra de respaldo)
 */
export function getCategoryById(id, categories = State.categories) {
  if (!id) return { id: "otros", name: "Otros", icon: "📦", color: "#64748b", budget: 0 };
  const list = Array.isArray(categories) && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const found = list.find((c) => c.id === id);
  if (found) return found;

  // Si no coincide por ID, intentar buscar por nombre exacto o normalizado (compatibilidad v2)
  const byName = list.find((c) => normalizeText(c.name) === normalizeText(id));
  if (byName) return byName;

  return { id, name: "Otros", icon: "📦", color: "#64748b", budget: 0 };
}

/**
 * Obtiene el nombre legible de una categoría
 */
export function getCategoryName(idOrName, categories = State.categories) {
  return getCategoryById(idOrName, categories).name;
}

/**
 * Añade una nueva categoría personalizada
 */
export function addCategory({ name, icon, color, budget = 0 }) {
  const cleanName = String(name || "").trim().slice(0, 40);
  if (!cleanName) {
    throw new Error("El nombre de la categoría no puede estar vacío");
  }

  const normalized = normalizeText(cleanName);
  const exists = State.categories.some((c) => normalizeText(c.name) === normalized);
  if (exists) {
    throw new Error("Ya existe una categoría con ese nombre");
  }

  // Generar ID seguro basado en slug o uid
  let baseId = cleanName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!baseId || State.categories.some((c) => c.id === baseId)) {
    baseId = `cat-${uid()}`;
  }

  const newCat = {
    id: baseId,
    name: cleanName,
    icon: String(icon || "🏷️").trim().slice(0, 8) || "🏷️",
    color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#64748b",
    budget: Math.max(0, Number(budget) || 0)
  };

  State.categories.push(newCat);
  return newCat;
}

/**
 * Actualiza una categoría existente
 */
export function updateCategory(id, { name, icon, color, budget }) {
  const cat = State.categories.find((c) => c.id === id);
  if (!cat) throw new Error("Categoría no encontrada");

  if (name !== undefined) {
    const cleanName = String(name).trim().slice(0, 40);
    if (!cleanName) throw new Error("El nombre de la categoría no puede estar vacío");
    const normalized = normalizeText(cleanName);
    const duplicate = State.categories.some((c) => c.id !== id && normalizeText(c.name) === normalized);
    if (duplicate) throw new Error("Ya existe otra categoría con ese nombre");
    cat.name = cleanName;
  }

  if (icon !== undefined) {
    cat.icon = String(icon || "🏷️").trim().slice(0, 8) || "🏷️";
  }

  if (color !== undefined) {
    cat.color = /^#[0-9a-fA-F]{6}$/.test(color) ? color : cat.color;
  }

  if (budget !== undefined) {
    cat.budget = Math.max(0, Number(budget) || 0);
  }

  return cat;
}

/**
 * Elimina una categoría reasignando sus gastos y reglas recurrentes a otra
 */
export function deleteCategory(id, reassignToId = "otros") {
  if (State.categories.length <= 1) {
    throw new Error("No puedes eliminar la única categoría restante");
  }

  const targetCat = State.categories.find((c) => c.id === id);
  if (!targetCat) throw new Error("Categoría no encontrada");

  let destinationId = reassignToId;
  // Si la categoría de destino no existe o es la misma que se borra, elegir otra disponible
  if (!State.categories.some((c) => c.id === destinationId) || destinationId === id) {
    const fallback = State.categories.find((c) => c.id !== id);
    destinationId = fallback ? fallback.id : "otros";
  }

  // Reasignar movimientos y reglas recurrentes
  State.expenses.forEach((e) => {
    if (e.cat === id) e.cat = destinationId;
  });

  State.recurring.forEach((r) => {
    if (r.cat === id) r.cat = destinationId;
  });

  State.categories = State.categories.filter((c) => c.id !== id);
  return { deletedId: id, reassignedTo: destinationId };
}

/**
 * Restaura las categorías iniciales por defecto sin borrar gastos existentes
 */
export function resetDefaultCategories() {
  const defaults = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  const defaultIds = new Set(defaults.map((c) => c.id));

  // Reasignar cualquier gasto cuya categoría no esté en los defaults a "otros"
  State.expenses.forEach((e) => {
    if (!defaultIds.has(e.cat)) e.cat = "otros";
  });

  State.recurring.forEach((r) => {
    if (!defaultIds.has(r.cat)) r.cat = "otros";
  });

  State.categories = defaults;
  return State.categories;
}

// ---- Validación y Migración de Estado ----

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

function isValidDate(str) {
  if (typeof str !== "string" || !DATE_RE.test(str)) return false;
  const [y, m, d] = str.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function sanitizeCategory(c, usedIds, usedNames) {
  if (!c || typeof c !== "object") return null;
  const name = String(c.name || "").trim().slice(0, 40);
  if (!name) return null;

  const normName = normalizeText(name);
  if (usedNames.has(normName)) return null; // Evitar nombres duplicados
  usedNames.add(normName);

  let id = typeof c.id === "string" && c.id.trim() ? c.id.trim() : "";
  if (!id || usedIds.has(id)) {
    id = `cat-${uid()}`;
  }
  usedIds.add(id);

  const icon = String(c.icon || "🏷️").trim().slice(0, 8) || "🏷️";
  const color = typeof c.color === "string" && /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : "#64748b";
  const budget = Math.max(0, Number(c.budget) || 0);

  return { id, name, icon, color, budget };
}

function resolveCatId(rawCat, idMap, nameMap, fallbackId) {
  if (typeof rawCat === "string") {
    if (idMap.has(rawCat)) return rawCat;
    const byName = nameMap.get(normalizeText(rawCat));
    if (byName) return byName;
  }
  return fallbackId;
}

function sanitizeExpense(e, usedIds, idMap, nameMap, fallbackId) {
  if (!e || typeof e !== "object" || !isValidDate(e.date)) return null;
  const amount = Number(e.amount);
  if (!isFinite(amount) || amount <= 0) return null;
  let id = typeof e.id === "string" && e.id ? e.id : "";
  if (!id || usedIds.has(id)) id = uid();
  usedIds.add(id);

  const clean = {
    id,
    desc: String(e.desc == null ? "" : e.desc).trim().slice(0, 80) || "Sin descripción",
    amount: Math.round(amount * 100) / 100,
    cat: resolveCatId(e.cat, idMap, nameMap, fallbackId),
    date: e.date
  };
  if (e.rid) clean.rid = String(e.rid);
  return clean;
}

function sanitizeRule(r, usedIds, idMap, nameMap, fallbackId) {
  if (!r || typeof r !== "object" || typeof r.desc !== "string" || !r.desc.trim()) return null;
  const amount = Number(r.amount);
  const day = Math.round(Number(r.day));
  if (!isFinite(amount) || amount <= 0 || !(day >= 1 && day <= 31)) return null;
  if (typeof r.from !== "string" || !MONTH_RE.test(r.from)) return null;
  let id = typeof r.id === "string" && r.id ? r.id : "";
  if (!id || usedIds.has(id)) id = uid();
  usedIds.add(id);

  return {
    id,
    desc: r.desc.trim().slice(0, 80),
    amount: Math.round(amount * 100) / 100,
    cat: resolveCatId(r.cat, idMap, nameMap, fallbackId),
    day,
    from: r.from,
    done: Array.isArray(r.done)
      ? r.done.filter((m) => typeof m === "string" && MONTH_RE.test(m))
      : []
  };
}

/**
 * Sanitiza y migra cualquier estado anterior (v1, v2) a la versión 3.
 */
export function sanitizeState(raw) {
  const src = raw && typeof raw === "object" ? raw : {};

  // 1. Sanitizar o inicializar categorías
  const catIds = new Set();
  const catNames = new Set();
  let categories = [];

  if (Array.isArray(src.categories) && src.categories.length > 0) {
    categories = src.categories.map((c) => sanitizeCategory(c, catIds, catNames)).filter(Boolean);
  }

  // Si no había categorías válidas (ej. migración de v1/v2), usar DEFAULT_CATEGORIES
  if (categories.length === 0) {
    categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    categories.forEach((c) => {
      catIds.add(c.id);
      catNames.add(normalizeText(c.name));
    });
  }

  // Mapas para resolver referencias de categorías (id directo o por nombre anterior)
  const idMap = new Set(categories.map((c) => c.id));
  const nameMap = new Map();
  categories.forEach((c) => nameMap.set(normalizeText(c.name), c.id));

  // Fallback seguro: "otros" si existe, o la primera categoría de la lista
  const fallbackCat = categories.find((c) => c.id === "otros") || categories[0];
  const fallbackId = fallbackCat.id;

  // 2. Sanitizar gastos y reglas recurrentes migrando e.cat a category.id
  const expIds = new Set();
  const ruleIds = new Set();
  const inExp = Array.isArray(src.expenses) ? src.expenses : [];
  const inRules = Array.isArray(src.recurring) ? src.recurring : [];
  const expenses = inExp.map((e) => sanitizeExpense(e, expIds, idMap, nameMap, fallbackId)).filter(Boolean);
  const recurring = inRules.map((r) => sanitizeRule(r, ruleIds, idMap, nameMap, fallbackId)).filter(Boolean);

  return {
    version: DATA_VERSION,
    categories,
    expenses,
    recurring,
    dismissed: Array.isArray(src.dismissed)
      ? src.dismissed.filter((k) => typeof k === "string")
      : [],
    budget: Math.max(0, Number(src.budget) || 0),
    currency: CURRENCIES.includes(src.currency) ? src.currency : detectDefaultCurrency(),
    dropped: inExp.length - expenses.length + (inRules.length - recurring.length)
  };
}

export function applyState(clean) {
  State.version = DATA_VERSION;
  State.categories = Array.isArray(clean.categories) && clean.categories.length > 0
    ? clean.categories
    : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  State.expenses = clean.expenses || [];
  State.recurring = clean.recurring || [];
  State.dismissed = clean.dismissed || [];
  State.budget = clean.budget || 0;
  State.currency = clean.currency || detectDefaultCurrency();
}

// ---- Persistencia: localStorage (síncrona) ----

function getLocalStorage() {
  if (typeof localStorage !== "undefined") return localStorage;
  return null;
}

export function loadState() {
  let dropped = 0;
  let raw = null;
  const ls = getLocalStorage();
  if (!ls) return { dropped };
  try {
    raw = ls.getItem(STORAGE_KEY);
    if (raw) {
      const clean = sanitizeState(JSON.parse(raw));
      dropped = clean.dropped;
      applyState(clean);
      if (dropped > 0 || (JSON.parse(raw).version || 1) < DATA_VERSION) {
        try { ls.setItem(STORAGE_KEY + "-previo", raw); } catch (e) {}
        saveState();
      }
    }
  } catch (err) {
    console.warn("No se pudo cargar el estado local:", err);
    try { if (raw) ls.setItem(STORAGE_KEY + "-corrupto", raw); } catch (e) {}
  }
  return { dropped };
}

export function saveState() {
  const ls = getLocalStorage();
  if (ls) {
    try {
      ls.setItem(STORAGE_KEY, JSON.stringify(State));
    } catch (err) {
      console.error("Error al guardar en localStorage:", err);
    }
  }

  // Sincronización en la nube (si estuviese activa)
  const w = typeof window !== "undefined" ? window : null;
  const Auth  = w && ((w.Spendly && w.Spendly.Auth) || w.__spendlyAuth);
  const Cloud = w && ((w.Spendly && w.Spendly.Cloud) || w.__spendlyCloud);
  if (Auth && Cloud) {
    const user = Auth.currentUser();
    if (user) {
      Cloud.scheduleSave(user.uid, State);
    }
  }

  return true;
}

// ---- Exportación CSV & JSON segura ----

export function sanitizeCsvCell(value, isNumeric = false) {
  if (isNumeric) {
    return String(value == null ? "" : value);
  }
  let s = String(value == null ? "" : value);
  s = s.replace(/"/g, '""');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  return '"' + s + '"';
}

export const sanitizeCsvText = sanitizeCsvCell;

function isIOS() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function anchorDownload(filename, data, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}

export function downloadFile({ filename, data, type = "text/csv;charset=utf-8" }) {
  if (isIOS() && typeof File === "function" && navigator.canShare && navigator.share) {
    try {
      const file = new File([data], filename, { type: type.split(";")[0] });
      if (navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: filename }).then(
          () => "shared",
          (err) => (err && err.name === "AbortError" ? "cancelled" : anchorDownload(filename, data, type))
        );
      }
    } catch (e) {
      /* fall through to anchor download */
    }
  }
  return Promise.resolve(anchorDownload(filename, data, type));
}

export function exportMonthCsv(monthStr) {
  const rows = State.expenses
    .filter((e) => e.date.startsWith(monthStr))
    .sort((a, b) => a.date.localeCompare(b.date));

  const header = "Fecha,Descripción,Categoría,Importe,Moneda";
  const body = rows.map((e) =>
    [
      e.date,
      sanitizeCsvCell(e.desc),
      sanitizeCsvCell(getCategoryName(e.cat)),
      Number(e.amount).toFixed(2),
      State.currency
    ].join(",")
  );

  const csvContent = "\uFEFF" + [header, ...body].join("\n");
  return downloadFile({
    filename: `gastos-${monthStr}.csv`,
    data: csvContent
  });
}

export function exportEvolutionCsv(monthsList) {
  const categories = State.categories;
  const calcCatTotal = (expenses, catId) =>
    expenses
      .filter((x) => x.cat === catId)
      .reduce((acc, curr) => acc + curr.amount, 0)
      .toFixed(2);

  const calcMonthTotal = (expenses) =>
    expenses.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2);

  const header = ["Mes", "Total", ...categories.map((c) => sanitizeCsvCell(c.name))].join(",");
  const rows = monthsList.map((m) => {
    const monthExpenses = State.expenses.filter((x) => x.date.startsWith(m));
    return [
      m,
      calcMonthTotal(monthExpenses),
      ...categories.map((c) => calcCatTotal(monthExpenses, c.id))
    ].join(",");
  });

  const csvContent = "\uFEFF" + [header, ...rows].join("\n");
  return downloadFile({
    filename: `evolucion-${monthsList[0]}_${monthsList[monthsList.length - 1]}.csv`,
    data: csvContent
  });
}

export function exportBackup() {
  const filename = `spendly-respaldo-${today()}.json`;
  return downloadFile({
    filename,
    data: JSON.stringify(State, null, 2),
    type: "application/json"
  });
}
