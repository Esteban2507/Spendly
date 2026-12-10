/**
 * ============================================================================
 * Spendly - Orquestador Principal de la Aplicación
 * ES Module — Punto de entrada que coordina módulos core, UI y vistas.
 * Zero-build: Vanilla ES6+ nativo
 * ============================================================================
 */

"use strict";

import {
  State,
  uid,
  ymOf,
  today,
  shiftMonth,
  sumExpenses,
  formatCurrency,
  loadState,
  saveState,
  exportMonthCsv,
  exportEvolutionCsv,
  exportBackup,
  detectDefaultCurrency,
  parseAmount,
  sanitizeState,
  applyState
} from "./core/state.js";
import { initStorage, saveToDB } from "./core/storage.js";
import { applyRecurring, detectRecurring } from "./core/recurring.js";
import { renderEvolution, getLastMonths, getMonthName } from "./core/chart.js";
import { initScanner } from "./scanner/scanner.js";
import { showToast } from "./ui/toast.js";
import { initTheme } from "./ui/theme.js";
import { renderSummary, initSummaryEvents } from "./views/summary.js";
import { renderMovements, initMovementsForm, setEditMode, refreshMovementsCategories } from "./views/movements.js";
import { renderRecurring } from "./views/recurring.js";
import { initSettings, updateAuthUI } from "./views/settings.js";

const $ = (id) => document.getElementById(id);

// Estado local de la vista
let currentMonth = ymOf(new Date());
let evolutionRange = 6;
let searchTerm = "";
let selectedCategoryChip = (State.categories && State.categories[0] && State.categories[0].id) || "comida";
let editingId = null;
let settingsController = null;

const Chart = {
  render: renderEvolution,
  getLastMonths,
  getMonthName
};

const Recurring = {
  apply: applyRecurring,
  detect: detectRecurring
};

function persistAndNotify() {
  saveState();
  saveToDB(State).catch(() => {});
}

function switchTab(tabName) {
  const btn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
  if (btn) btn.click();
}

function selectCategory(name) {
  selectedCategoryChip = name;
  const catSelect = $("cat");
  if (catSelect) catSelect.value = name;
  document.querySelectorAll("#cat-chips .chip-btn").forEach((c) => {
    c.classList.toggle("active", c.dataset.cat === name);
  });
}

function startEdit(expense) {
  switchTab("movements");
  editingId = setEditMode(expense, {
    today,
    getSelectedChip: () => selectedCategoryChip,
    setSelectedChip: (v) => { selectedCategoryChip = v; },
    selectCategory
  });
  const formCard = $("desc")?.closest(".card");
  if (formCard && formCard.scrollIntoView) {
    formCard.scrollIntoView({ block: "start" });
  }
  $("desc")?.focus();
}

/**
 * Renderiza todas las secciones activas de la aplicación
 */
function render() {
  // Etiqueta del mes actual
  const [y, mo] = currentMonth.split("-").map(Number);
  const monthDate = new Date(y, mo - 1, 1);
  const monthLabel = monthDate.toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric"
  });
  const mlabel = $("mlabel");
  if (mlabel) {
    mlabel.textContent = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);
  }

  // Totales de gastos en una sola pasada
  const prevMonthStr = shiftMonth(currentMonth, -1);
  const currentExpenses = [];
  const prevExpenses = [];
  State.expenses.forEach((e) => {
    if (e.date.startsWith(currentMonth)) currentExpenses.push(e);
    else if (e.date.startsWith(prevMonthStr)) prevExpenses.push(e);
  });
  const totalSpent = sumExpenses(currentExpenses);
  const prevTotal = sumExpenses(prevExpenses);

  // Renderizar vistas
  renderSummary({
    currentMonth,
    totalSpent,
    prevTotal,
    monthExpenses: currentExpenses,
    State,
    formatCurrency,
    Chart,
    showToast,
    evolutionRange,
    setCurrentMonth: (m) => { currentMonth = m; },
    renderAll: render
  });

  renderMovements({
    currentMonth,
    monthExpenses: currentExpenses,
    State,
    formatCurrency,
    searchTerm,
    startEdit,
    persistAndNotify,
    renderAll: render,
    showToast
  });

  renderRecurring({
    State,
    formatCurrency,
    uid,
    ymOf,
    Recurring,
    persistAndNotify,
    renderAll: render,
    showToast
  });
}

/**
 * Gestión de pestañas (.tabs-nav)
 */
function initTabs() {
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  tabButtons.forEach((btn) => {
    btn.onclick = () => {
      const targetTab = btn.getAttribute("data-tab");

      tabButtons.forEach((b) => b.classList.remove("active"));
      tabContents.forEach((c) => c.classList.remove("active"));

      btn.classList.add("active");
      const activeContent = $(`tab-${targetTab}`);
      if (activeContent) {
        activeContent.classList.add("active");
      }

      if (targetTab === "summary") {
        setTimeout(render, 50);
      } else if (targetTab === "settings" && settingsController) {
        settingsController.refreshCategoriesList();
      }
    };
  });
}

/**
 * Integración opcional con Firebase Auth + Cloud Firestore
 */
function initAuthFlow() {
  const Auth = (window.Spendly && window.Spendly.Auth) || window.__spendlyAuth;
  const Cloud = (window.Spendly && window.Spendly.Cloud) || window.__spendlyCloud;

  if (!Auth || !Cloud) return;

  Auth.init();
  Cloud.init();

  const doLogin = () => {
    Auth.signIn().catch((err) => {
      if (err.code !== "auth/popup-closed-by-user") {
        showToast("Error al iniciar sesión. Inténtalo de nuevo.", "error", "⚠️");
      }
    });
  };

  const doLogout = () => {
    const user = Auth.currentUser();
    const promise = user ? Cloud.saveNow(user.uid, State) : Promise.resolve();
    promise.finally(() => {
      Auth.signOut().then(() => {
        showToast("Sesión cerrada correctamente.", "info", "👋");
      });
    });
  };

  const btnLogin = $("btn-auth-login");
  const btnLogout = $("btn-auth-logout");
  const btnLoginSettings = $("btn-auth-login-settings");
  const btnLogoutSettings = $("btn-auth-logout-settings");

  if (btnLogin) btnLogin.onclick = doLogin;
  if (btnLogout) btnLogout.onclick = doLogout;
  if (btnLoginSettings) btnLoginSettings.onclick = doLogin;
  if (btnLogoutSettings) btnLogoutSettings.onclick = doLogout;

  Auth.onAuthChange((user) => {
    updateAuthUI(user);

    if (user) {
      showToast(`Bienvenido, ${user.displayName || user.email} 👋`, "success", "☁️");

      Cloud.loadFromCloud(user.uid).then((cloudState) => {
        if (cloudState) {
          const merged = Cloud.mergeStates(State, cloudState);
          if (merged) {
            applyState({ state: merged, dropped: 0 });
            persistAndNotify();
            render();
            showToast("Datos sincronizados desde la nube ✓", "success", "☁️");
          }
        } else {
          Cloud.scheduleSave(user.uid, State);
        }
      });
    }
  });
}

/**
 * Inicialización de la aplicación
 */
async function init() {
  initTheme(showToast);
  initTabs();

  // 1. Carga síncrona inmediata desde localStorage
  const loadInfo = loadState();
  if (State.categories && State.categories.length > 0 && !State.categories.some(c => c.id === selectedCategoryChip)) {
    selectedCategoryChip = State.categories[0].id;
  }

  // 2. Navegación de mes (#prev, #next)
  const prevBtn = $("prev");
  const nextBtn = $("next");
  if (prevBtn) {
    prevBtn.onclick = () => {
      currentMonth = shiftMonth(currentMonth, -1);
      render();
    };
  }
  if (nextBtn) {
    nextBtn.onclick = () => {
      currentMonth = shiftMonth(currentMonth, 1);
      render();
    };
  }

  // 3. Exportar mes actual a CSV (#csv)
  const csvBtn = $("csv");
  if (csvBtn) {
    csvBtn.onclick = () => {
      exportMonthCsv(currentMonth).then((r) => {
        if (r !== "cancelled") {
          showToast(
            r === "shared" ? "CSV de movimientos compartido" : "CSV de movimientos descargado",
            "success",
            "📥"
          );
        }
      });
    };
  }

  // 4. Búsqueda en tiempo real de movimientos (con debounce de 120ms)
  const searchInput = $("search");
  if (searchInput) {
    let searchTimer = null;
    searchInput.oninput = (e) => {
      searchTerm = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        renderMovements({
          currentMonth,
          State,
          formatCurrency,
          searchTerm,
          startEdit,
          persistAndNotify,
          renderAll: render,
          showToast
        });
      }, 120);
    };
  }

  // 5. Inicializar vistas y formularios
  initMovementsForm({
    State,
    uid,
    today,
    ymOf,
    parseAmount,
    Recurring,
    Chart,
    formatCurrency,
    showToast,
    persistAndNotify,
    renderAll: render,
    getEditingId: () => editingId,
    setEditingId: (id) => { editingId = id; },
    getSelectedChip: () => selectedCategoryChip,
    setSelectedChip: (v) => { selectedCategoryChip = v; },
    setCurrentMonth: (m) => { currentMonth = m; }
  });

  settingsController = initSettings({
    State,
    detectDefaultCurrency,
    applyState,
    sanitizeState,
    persistAndNotify,
    renderAll: render,
    showToast,
    exportBackup,
    setEditMode: (exp) => {
      editingId = setEditMode(exp, {
        today,
        getSelectedChip: () => selectedCategoryChip,
        setSelectedChip: (v) => { selectedCategoryChip = v; },
        selectCategory
      });
    },
    onCategoriesChanged: () => {
      if (!State.categories.some((c) => c.id === selectedCategoryChip)) {
        selectedCategoryChip = State.categories[0]?.id || "otros";
      }
      refreshMovementsCategories(
        State.categories,
        () => selectedCategoryChip,
        selectCategory
      );
    }
  });

  initSummaryEvents({
    getEvolutionRange: () => evolutionRange,
    setEvolutionRange: (v) => {
      evolutionRange = v;
      render();
    },
    getCurrentMonth: () => currentMonth,
    setCurrentMonth: (m) => { currentMonth = m; },
    renderAll: render,
    showToast,
    exportEvolutionCsv,
    Chart
  });

  // 6. Inicializar Escáner de Comprobantes
  initScanner({
    showToast,
    onAddExpense: (expense) => {
      State.expenses.push({
        id: expense.id,
        desc: expense.desc,
        amount: expense.amount,
        cat: expense.cat,
        date: expense.date
      });

      if (expense.isRecurring) {
        State.recurring.push({
          id: uid(),
          desc: expense.desc,
          amount: expense.amount,
          cat: expense.cat,
          day: Number(expense.date.slice(8)),
          from: expense.date.slice(0, 7),
          done: [expense.date.slice(0, 7)]
        });
        Recurring.apply();
      }

      currentMonth = expense.date.slice(0, 7);
      persistAndNotify();
      render();
      showToast(`¡Gasto de ${formatCurrency(expense.amount)} añadido del comprobante!`, "success", "🧾");
    }
  });

  // 7. Aplicar gastos recurrentes del mes
  const recurringResult = Recurring.apply();
  if (recurringResult.changed) saveState();

  // 8. Persistencia de almacenamiento del navegador
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  // 9. Registro del Service Worker
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  // 10. Primer renderizado
  render();

  if (loadInfo.dropped > 0) {
    const n = loadInfo.dropped;
    showToast(
      n === 1
        ? "Se omitió 1 registro dañado al cargar tus datos"
        : `Se omitieron ${n} registros dañados al cargar tus datos`,
      "info",
      "⚠️"
    );
  }
  if (recurringResult.added > 0) {
    const n = recurringResult.added;
    showToast(
      n === 1
        ? "Se añadió 1 gasto recurrente de este mes"
        : `Se añadieron ${n} gastos recurrentes de este mes`,
      "info",
      "🔄"
    );
  }

  // 11. Carga asíncrona no bloqueante desde IndexedDB y migración automática
  initStorage(State, applyState).then((idbRes) => {
    if (idbRes) {
      if (!State.categories.some((c) => c.id === selectedCategoryChip)) {
        selectedCategoryChip = State.categories[0]?.id || "otros";
      }
      refreshMovementsCategories(
        State.categories,
        () => selectedCategoryChip,
        selectCategory
      );
      if (settingsController) settingsController.syncInputs();
      const idbRec = Recurring.apply();
      if (idbRec.changed) persistAndNotify();
      render();
    }
  }).catch(() => {});

  // 12. Inicializar flujo de autenticación si Firebase está configurado
  initAuthFlow();
}

// Iniciar aplicación cuando el DOM esté listo
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
