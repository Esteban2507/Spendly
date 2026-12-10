/**
 * ============================================================================
 * Vista: Ajustes, Presupuesto y Respaldo
 * ES Module — Presupuesto, divisa, respaldos JSON y UI de autenticación
 * ============================================================================
 */

"use strict";

import {
  getCategoryById,
  addCategory,
  updateCategory,
  deleteCategory,
  resetDefaultCategories,
  normalizeText
} from "../core/state.js";

const $ = (id) => document.getElementById(id);

/**
 * Inicializa los eventos de la pestaña Ajustes.
 */
export function initSettings({
  State,
  detectDefaultCurrency,
  applyState,
  sanitizeState,
  persistAndNotify,
  renderAll,
  showToast,
  exportBackup,
  setEditMode,
  onCategoriesChanged
}) {
  const budgetInput = $("budget");
  const curSelect = $("cur");
  const bkBtn = $("bk");
  const rsBtn = $("rs");
  const rsFile = $("rsfile");

  if (budgetInput) {
    budgetInput.value = State.budget > 0 ? State.budget : "";
    budgetInput.onchange = () => {
      State.budget = Math.max(0, parseFloat(budgetInput.value) || 0);
      persistAndNotify();
      renderAll();
      showToast("Presupuesto mensual actualizado", "success", "🎯");
    };
  }

  if (curSelect) {
    curSelect.value = State.currency || detectDefaultCurrency();
    curSelect.onchange = () => {
      State.currency = curSelect.value;
      persistAndNotify();
      renderAll();
      showToast(`Divisa cambiada a ${State.currency}`, "info", "💱");
    };
  }

  // Descargar respaldo JSON
  if (bkBtn) {
    bkBtn.onclick = () => {
      exportBackup().then((result) => {
        if (result !== "cancelled") {
          showToast(
            result === "shared" ? "Copia compartida" : "Copia de seguridad descargada",
            "success",
            "💾"
          );
        }
      });
    };
  }

  // Restaurar respaldo JSON
  if (rsBtn && rsFile) {
    rsBtn.onclick = () => rsFile.click();

    rsFile.onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;

      try {
        const text = await file.text();
        const imported = JSON.parse(text);

        if (!imported || !Array.isArray(imported.expenses)) {
          throw new Error("Formato inválido");
        }

        const clean = sanitizeState(imported);
        const skipped = clean.dropped > 0 ? `; se omitirán ${clean.dropped} registros dañados` : "";
        const ok = window.confirm(
          `Esto reemplazará los datos actuales por los del archivo (${clean.expenses.length} movimientos${skipped}). ¿Continuar?`
        );
        if (!ok) return;

        if (setEditMode) setEditMode(null);
        applyState(clean);

        persistAndNotify();
        if (budgetInput) budgetInput.value = State.budget > 0 ? State.budget : "";
        if (curSelect) curSelect.value = State.currency;
        renderCategoriesList();
        renderAll();
        if (onCategoriesChanged) onCategoriesChanged();
        showToast("¡Respaldo restaurado con éxito!", "success", "✨");
      } catch (err) {
        alert("No se pudo leer el archivo. Asegúrate de que sea un respaldo JSON de Spendly.");
      }
    };
  }

  // ── Gestión de Categorías Personalizadas ────────────────────────────────────
  const categoriesList = $("settings-categories-list");
  const catEditorBox = $("category-editor-box");
  const catEditorHeadingText = $("cat-editor-heading-text");
  const catEditName = $("cat-edit-name");
  const catEditIcon = $("cat-edit-icon");
  const catEditColor = $("cat-edit-color");
  const emojiPickerQuick = $("emoji-picker-quick");
  const colorPaletteQuick = $("color-palette-quick");
  const btnSaveCategory = $("btn-save-category");
  const btnCancelCatEdit = $("btn-cancel-cat-edit");
  const catEditorError = $("cat-editor-error");
  const btnResetCategories = $("btn-reset-categories");

  // Modal de eliminación segura
  const catDeleteModal = $("cat-delete-modal");
  const catDeleteMsg = $("cat-delete-msg");
  const reassignCatSelect = $("reassign-cat-select");
  const btnCloseCatModal = $("btn-close-cat-modal");
  const btnCancelCatDelete = $("btn-cancel-cat-delete");
  const btnConfirmCatDelete = $("btn-confirm-cat-delete");

  let editingCatId = null;
  let pendingDeleteCatId = null;

  const POPULAR_EMOJIS = [
    "🍔", "🚗", "🏠", "🎮", "💊", "🛍️", "📱", "📦",
    "✈️", "☕", "👕", "💡", "🐾", "🎁", "⚽", "🍿",
    "💼", "🏖️", "🛠️", "💰"
  ];

  const POPULAR_COLORS = [
    "#00E5BC", "#3b82f6", "#8b5cf6", "#ec4899",
    "#f59e0b", "#10b981", "#ef4444", "#6366f1",
    "#14b8a6", "#f97316", "#84cc16", "#06b6d4"
  ];

  function showCatError(msg) {
    if (!catEditorError) return;
    if (msg) {
      catEditorError.textContent = msg;
      catEditorError.style.display = "block";
    } else {
      catEditorError.textContent = "";
      catEditorError.style.display = "none";
    }
  }

  function resetCategoryForm() {
    editingCatId = null;
    if (catEditorHeadingText) catEditorHeadingText.textContent = "Nueva categoría";
    if (catEditName) catEditName.value = "";
    if (catEditIcon) catEditIcon.value = "🏷️";
    if (catEditColor) catEditColor.value = "#00E5BC";
    if (btnSaveCategory) btnSaveCategory.textContent = "Guardar Categoría";
    if (btnCancelCatEdit) btnCancelCatEdit.style.display = "none";
    showCatError("");
    updateActivePickers("🏷️", "#00E5BC");
  }

  function updateActivePickers(currentIcon, currentColor) {
    if (emojiPickerQuick) {
      emojiPickerQuick.querySelectorAll(".emoji-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.emoji === currentIcon);
      });
    }
    if (colorPaletteQuick) {
      colorPaletteQuick.querySelectorAll(".color-btn").forEach((btn) => {
        btn.classList.toggle("active", (btn.dataset.color || "").toLowerCase() === (currentColor || "").toLowerCase());
      });
    }
  }

  function setEditingCategory(cat) {
    editingCatId = cat.id;
    if (catEditorHeadingText) catEditorHeadingText.textContent = `Editar categoría: ${cat.name}`;
    if (catEditName) {
      catEditName.value = cat.name;
      catEditName.focus();
    }
    if (catEditIcon) catEditIcon.value = cat.icon || "🏷️";
    if (catEditColor) catEditColor.value = cat.color || "#00E5BC";
    if (btnSaveCategory) btnSaveCategory.textContent = "Actualizar Categoría";
    if (btnCancelCatEdit) btnCancelCatEdit.style.display = "inline-flex";
    showCatError("");
    updateActivePickers(cat.icon, cat.color);
    if (catEditorBox && catEditorBox.scrollIntoView) {
      catEditorBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function renderCategoriesList() {
    if (!categoriesList) return;
    categoriesList.replaceChildren();

    if (!Array.isArray(State.categories) || State.categories.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "No hay categorías configuradas.";
      categoriesList.appendChild(empty);
      return;
    }

    // Conteo en una sola pasada O(N) en lugar de O(C * N)
    const countsByCat = {};
    State.expenses.forEach((e) => {
      countsByCat[e.cat] = (countsByCat[e.cat] || 0) + 1;
    });

    const frag = document.createDocumentFragment();
    State.categories.forEach((cat) => {
      const card = document.createElement("div");
      card.className = "category-item-card";

      const preview = document.createElement("div");
      preview.className = "category-badge-preview";

      const dot = document.createElement("div");
      dot.className = "cat-color-dot";
      dot.style.backgroundColor = cat.color || "#888888";

      const iconSpan = document.createElement("span");
      iconSpan.className = "cat-item-icon";
      iconSpan.textContent = cat.icon || "🏷️";

      const nameSpan = document.createElement("span");
      nameSpan.className = "cat-item-name";
      nameSpan.textContent = cat.name;

      const count = countsByCat[cat.id] || 0;
      const pill = document.createElement("span");
      pill.className = "cat-count-pill";
      pill.textContent = `${count} ${count === 1 ? "movimiento" : "movimientos"}`;

      preview.appendChild(dot);
      preview.appendChild(iconSpan);
      preview.appendChild(nameSpan);
      preview.appendChild(pill);

      const actions = document.createElement("div");
      actions.className = "category-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn-secondary";
      editBtn.title = `Editar ${cat.name}`;
      editBtn.textContent = "✏️";
      editBtn.onclick = () => setEditingCategory(cat);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn-secondary";
      deleteBtn.title = `Eliminar ${cat.name}`;
      deleteBtn.textContent = "🗑️";
      deleteBtn.onclick = () => handleDeleteCategory(cat);

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      card.appendChild(preview);
      card.appendChild(actions);
      frag.appendChild(card);
    });
    categoriesList.appendChild(frag);
  }

  function handleDeleteCategory(cat) {
    if (State.categories.length <= 1) {
      showToast("No puedes eliminar la única categoría existente", "error", "⚠️");
      return;
    }

    const expensesCount = State.expenses.filter((e) => e.cat === cat.id).length;
    const recurringCount = State.recurring.filter((r) => r.cat === cat.id).length;
    const totalAffected = expensesCount + recurringCount;

    if (totalAffected > 0) {
      pendingDeleteCatId = cat.id;
      if (catDeleteMsg) {
        catDeleteMsg.textContent = `La categoría «${cat.name}» tiene ${totalAffected} movimiento(s) y/o regla(s) asociada(s). Para eliminarla de forma segura, selecciona a qué categoría deseas reasignarlos:`;
      }
      if (reassignCatSelect) {
        reassignCatSelect.replaceChildren();
        State.categories
          .filter((c) => c.id !== cat.id)
          .forEach((c) => {
            const opt = document.createElement("option");
            opt.value = c.id;
            opt.textContent = `${c.icon} ${c.name}`;
            reassignCatSelect.appendChild(opt);
          });
      }
      if (catDeleteModal) catDeleteModal.hidden = false;
    } else {
      const confirmDelete = window.confirm(`¿Estás seguro de eliminar la categoría «${cat.name}»?`);
      if (!confirmDelete) return;

      deleteCategory(cat.id);
      if (editingCatId === cat.id) resetCategoryForm();
      persistAndNotify();
      renderCategoriesList();
      renderAll();
      if (onCategoriesChanged) onCategoriesChanged();
      showToast(`Categoría «${cat.name}» eliminada`, "info", "🗑️");
    }
  }

  // Inicializar pickers rápidos
  if (emojiPickerQuick) {
    emojiPickerQuick.replaceChildren();
    POPULAR_EMOJIS.forEach((emoji) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "emoji-btn";
      btn.dataset.emoji = emoji;
      btn.textContent = emoji;
      btn.onclick = () => {
        if (catEditIcon) catEditIcon.value = emoji;
        updateActivePickers(emoji, catEditColor ? catEditColor.value : "#00E5BC");
      };
      emojiPickerQuick.appendChild(btn);
    });
  }

  if (colorPaletteQuick) {
    colorPaletteQuick.replaceChildren();
    POPULAR_COLORS.forEach((color) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-btn";
      btn.dataset.color = color;
      btn.style.backgroundColor = color;
      btn.onclick = () => {
        if (catEditColor) catEditColor.value = color;
        updateActivePickers(catEditIcon ? catEditIcon.value : "🏷️", color);
      };
      colorPaletteQuick.appendChild(btn);
    });
  }

  if (catEditColor) {
    catEditColor.oninput = () => {
      updateActivePickers(catEditIcon ? catEditIcon.value : "🏷️", catEditColor.value);
    };
  }

  if (catEditIcon) {
    catEditIcon.oninput = () => {
      updateActivePickers(catEditIcon.value, catEditColor ? catEditColor.value : "#00E5BC");
    };
  }

  if (btnCancelCatEdit) {
    btnCancelCatEdit.onclick = () => {
      resetCategoryForm();
    };
  }

  if (btnSaveCategory) {
    btnSaveCategory.onclick = () => {
      const name = catEditName ? catEditName.value.trim() : "";
      if (!name) {
        showCatError("El nombre de la categoría no puede estar vacío.");
        return;
      }

      const normalizedInput = normalizeText(name);
      const isDuplicate = State.categories.some(
        (c) => c.id !== editingCatId && normalizeText(c.name) === normalizedInput
      );
      if (isDuplicate) {
        showCatError("Ya existe una categoría con un nombre idéntico o similar.");
        return;
      }

      const icon = (catEditIcon && catEditIcon.value.trim()) || "🏷️";
      const color = (catEditColor && catEditColor.value.trim()) || "#00E5BC";

      if (editingCatId) {
        updateCategory(editingCatId, { name, icon, color });
        showToast(`Categoría «${name}» actualizada`, "success", "🏷️");
      } else {
        addCategory({ name, icon, color });
        showToast(`Categoría «${name}» creada`, "success", "✨");
      }

      resetCategoryForm();
      persistAndNotify();
      renderCategoriesList();
      renderAll();
      if (onCategoriesChanged) onCategoriesChanged();
    };
  }

  if (btnResetCategories) {
    btnResetCategories.onclick = () => {
      const ok = window.confirm(
        "¿Deseas restaurar las 8 categorías originales de Spendly? Los movimientos existentes de categorías personalizadas se reasignarán a 'Otros'."
      );
      if (!ok) return;

      resetDefaultCategories();
      resetCategoryForm();
      persistAndNotify();
      renderCategoriesList();
      renderAll();
      if (onCategoriesChanged) onCategoriesChanged();
      showToast("Categorías por defecto restauradas", "success", "🔄");
    };
  }

  // Manejadores del modal de eliminación y reasignación
  function closeDeleteModal() {
    pendingDeleteCatId = null;
    if (catDeleteModal) catDeleteModal.hidden = true;
  }

  if (btnCloseCatModal) btnCloseCatModal.onclick = closeDeleteModal;
  if (btnCancelCatDelete) btnCancelCatDelete.onclick = closeDeleteModal;
  if (catDeleteModal) {
    catDeleteModal.addEventListener("click", (e) => {
      if (e.target === catDeleteModal) closeDeleteModal();
    });
  }
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && catDeleteModal && !catDeleteModal.hidden) {
      closeDeleteModal();
    }
  });
  if (btnConfirmCatDelete) {
    btnConfirmCatDelete.onclick = () => {
      if (!pendingDeleteCatId) return;
      const targetCatId = reassignCatSelect ? reassignCatSelect.value : "otros";
      const deletedCat = getCategoryById(pendingDeleteCatId, State.categories);

      deleteCategory(pendingDeleteCatId, targetCatId);
      if (editingCatId === pendingDeleteCatId) resetCategoryForm();

      closeDeleteModal();
      persistAndNotify();
      renderCategoriesList();
      renderAll();
      if (onCategoriesChanged) onCategoriesChanged();
      showToast(
        `Categoría «${deletedCat.name}» eliminada y movimientos reasignados`,
        "info",
        "🗑️"
      );
    };
  }

  function syncInputs() {
    if (budgetInput) budgetInput.value = State.budget > 0 ? State.budget : "";
    if (curSelect) curSelect.value = State.currency || detectDefaultCurrency();
    renderCategoriesList();
  }

  // Render inicial de la lista de categorías
  renderCategoriesList();

  return {
    refreshCategoriesList: renderCategoriesList,
    syncInputs
  };
}

/**
 * Actualiza la interfaz de usuario de autenticación tanto en el Header como en Ajustes
 * @param {object|null} user - Objeto de usuario de Firebase o null
 */
export function updateAuthUI(user) {
  // ── Header ────────────────────────────────────────────────────────────────
  const avatarEl = $("auth-user-avatar");
  const nameEl = $("auth-user-name");
  const loggedInEl = $("auth-logged-in");
  const loggedOutEl = $("auth-logged-out");

  if (loggedInEl) loggedInEl.hidden = !user;
  if (loggedOutEl) loggedOutEl.hidden = !!user;

  if (user) {
    if (avatarEl) {
      if (user.photoURL) {
        avatarEl.src = user.photoURL;
        avatarEl.style.display = "";
      } else {
        avatarEl.style.display = "none";
      }
    }
    if (nameEl) nameEl.textContent = user.displayName || user.email || "Usuario";
  }

  // ── Pestaña Ajustes ───────────────────────────────────────────────────────
  const settingsIn = $("settings-logged-in");
  const settingsOut = $("settings-logged-out");

  if (settingsIn) settingsIn.hidden = !user;
  if (settingsOut) settingsOut.hidden = !!user;

  if (user) {
    const settingsAvatar = $("settings-user-avatar");
    const settingsName = $("settings-user-name");
    const settingsEmail = $("settings-user-email");

    if (settingsAvatar) {
      settingsAvatar.src = user.photoURL || "";
      settingsAvatar.style.display = user.photoURL ? "" : "none";
    }
    if (settingsName) settingsName.textContent = user.displayName || "Usuario";
    if (settingsEmail) settingsEmail.textContent = user.email || "";
  }
}
