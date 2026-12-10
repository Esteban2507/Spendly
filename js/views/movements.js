/**
 * ============================================================================
 * Vista: Movimientos
 * Renderiza la lista de movimientos y gestiona el formulario de alta/edición.
 * ============================================================================
 */

"use strict";

import { getCategoryById } from "../core/state.js";

function createElement(tag, className, textContent) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (textContent !== undefined && textContent !== null) el.textContent = textContent;
  return el;
}

const $ = (id) => document.getElementById(id);

/**
 * Renderiza la lista de movimientos del mes con filtro y búsqueda aplicados.
 */
export function renderMovements({
  currentMonth,
  monthExpenses: prefilteredMonthExpenses,
  State,
  formatCurrency,
  searchTerm,
  startEdit,
  persistAndNotify,
  renderAll,
  showToast
}) {
  const selectedCat = $("filter") ? $("filter").value : "";
  const filterTerm = (searchTerm || "").toLowerCase().trim();

  const monthExpenses = Array.isArray(prefilteredMonthExpenses)
    ? prefilteredMonthExpenses
    : State.expenses.filter((e) => e.date.startsWith(currentMonth));
  const filtered = monthExpenses.filter((e) => {
    const matchCat = !selectedCat || e.cat === selectedCat;
    const catObj = getCategoryById(e.cat, State.categories);
    const matchSearch =
      !filterTerm ||
      (e.desc && e.desc.toLowerCase().includes(filterTerm)) ||
      (catObj && catObj.name.toLowerCase().includes(filterTerm));
    return matchCat && matchSearch;
  });

  filtered.sort((a, b) => b.date.localeCompare(a.date));

  const listContainer = $("list");
  if (!listContainer) return;
  listContainer.replaceChildren();

  if (filtered.length === 0) {
    const emptyMsg =
      monthExpenses.length === 0
        ? "Aún no hay gastos registrados este mes. ¡Añade uno arriba!"
        : "No encontramos movimientos con ese criterio de búsqueda.";
    listContainer.appendChild(createElement("div", "empty", emptyMsg));
    return;
  }

  const listFrag = document.createDocumentFragment();
  filtered.forEach((item) => {
    const cat = getCategoryById(item.cat, State.categories);
    const color = cat.color || "#64748b";
    const icon = cat.icon || "🏷️";

    const row = createElement("div", "movement-item");

    const leftDiv = createElement("div", "movement-left");
    const iconDiv = createElement("div", "movement-icon", icon);
    iconDiv.style.backgroundColor = color + "1a";

    const infoDiv = createElement("div", "movement-info");
    const descEl = createElement("div", "movement-desc", item.desc);

    const metaDiv = createElement("div", "movement-meta");
    const dateFormatted = `${item.date.slice(8)}/${item.date.slice(5, 7)}`;
    metaDiv.appendChild(document.createTextNode(dateFormatted));

    const catBadge = createElement("span", "badge-pill");
    catBadge.style.backgroundColor = color + "18";
    catBadge.style.color = "var(--tx)";
    catBadge.style.borderColor = color + "40";
    catBadge.textContent = `${icon} ${cat.name}`;
    metaDiv.appendChild(catBadge);

    if (item.rid) {
      const recBadge = createElement("span", "badge-pill", "↻ Recurrente");
      recBadge.style.backgroundColor = "var(--ac-light)";
      recBadge.style.color = "var(--ac)";
      metaDiv.appendChild(recBadge);
    }

    infoDiv.appendChild(descEl);
    infoDiv.appendChild(metaDiv);
    leftDiv.appendChild(iconDiv);
    leftDiv.appendChild(infoDiv);

    const rightDiv = createElement("div", "movement-right");
    const amtEl = createElement("div", "movement-amount", formatCurrency(item.amount));

    const editBtn = createElement("button", "edit-btn", "✏️");
    editBtn.type = "button";
    editBtn.title = "Editar este gasto";
    editBtn.setAttribute("aria-label", `Editar gasto ${item.desc}`);
    editBtn.onclick = () => startEdit(item);

    const delBtn = createElement("button", "del-btn", "🗑️");
    delBtn.title = "Eliminar este gasto";
    delBtn.setAttribute("aria-label", `Eliminar gasto ${item.desc}`);
    delBtn.onclick = () => {
      const ok = window.confirm(`¿Deseas eliminar "${item.desc}" (${formatCurrency(item.amount)})?`);
      if (ok) {
        State.expenses = State.expenses.filter((x) => x.id !== item.id);
        persistAndNotify();
        renderAll();
        showToast(`Gasto "${item.desc}" eliminado`, "info", "🗑️");
      }
    };

    rightDiv.appendChild(amtEl);
    rightDiv.appendChild(editBtn);
    rightDiv.appendChild(delBtn);

    row.appendChild(leftDiv);
    row.appendChild(rightDiv);
    listFrag.appendChild(row);
  });
  listContainer.appendChild(listFrag);
}

/**
 * Inicializa los chips de categoría en el formulario de alta.
 */
export function initCategoryChips(categories, getSelectedChip, selectCategory) {
  const container = $("cat-chips");
  if (!container) return;
  container.replaceChildren();

  const currentSelected = getSelectedChip();

  categories.forEach((cat) => {
    const chip = createElement("button", "chip-btn");
    chip.type = "button";
    chip.style.setProperty("--chip-color", cat.color);
    chip.style.setProperty("--chip-bg", cat.color + "1a");

    chip.appendChild(createElement("span", "chip-icon", cat.icon));
    chip.appendChild(createElement("span", "chip-name", cat.name));

    if (cat.id === currentSelected) chip.classList.add("active");
    chip.dataset.cat = cat.id;
    chip.onclick = () => selectCategory(cat.id);
    container.appendChild(chip);
  });
}

/**
 * Actualiza los selectores de categoría en el formulario y en el filtro
 */
export function refreshMovementsCategories(categoriesOrState, getSelectedChip, selectCategory) {
  const categories = Array.isArray(categoriesOrState)
    ? categoriesOrState
    : (categoriesOrState && categoriesOrState.categories) || [];
  const catSelect = $("cat");
  const filterSelect = $("filter");

  if (catSelect) {
    const prevVal = catSelect.value;
    catSelect.replaceChildren();
    categories.forEach((c) => catSelect.appendChild(new Option(`${c.icon} ${c.name}`, c.id)));
    if (prevVal && categories.some((c) => c.id === prevVal)) {
      catSelect.value = prevVal;
    } else if (categories[0]) {
      catSelect.value = categories[0].id;
    }
  }

  if (filterSelect) {
    const prevFilter = filterSelect.value;
    filterSelect.replaceChildren();
    filterSelect.appendChild(new Option("Todas las categorías", ""));
    categories.forEach((c) => filterSelect.appendChild(new Option(`${c.icon} ${c.name}`, c.id)));
    if (prevFilter && categories.some((c) => c.id === prevFilter)) {
      filterSelect.value = prevFilter;
    }
  }

  if (getSelectedChip && selectCategory) {
    initCategoryChips(categories, getSelectedChip, selectCategory);
  }
}

/**
 * Inicializa el formulario de movimientos: chips, selectores, eventos de alta/edición.
 */
export function initMovementsForm({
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
  renderAll,
  getEditingId,
  setEditingId,
  getSelectedChip,
  setSelectedChip,
  setCurrentMonth
}) {
  const catSelect = $("cat");
  const filterSelect = $("filter");

  function selectCategory(id) {
    setSelectedChip(id);
    if (catSelect) catSelect.value = id;
    document.querySelectorAll("#cat-chips .chip-btn").forEach((c) =>
      c.classList.toggle("active", c.dataset.cat === id)
    );
  }

  refreshMovementsCategories(State.categories, getSelectedChip, selectCategory);

  if (catSelect) {
    catSelect.onchange = () => selectCategory(catSelect.value);
  }

  const dateEl = $("date");
  if (dateEl) dateEl.value = today();

  if (filterSelect) filterSelect.onchange = renderAll;

  function handleAddExpense() {
    const descInput = $("desc");
    const amtInput = $("amt");
    const dateInput = $("date");
    const recCheckbox = $("rec");
    const errBox = $("err");

    const desc = descInput.value.trim();
    const amountVal = parseAmount(amtInput.value);
    const dateVal = dateInput.value;
    const catVal = getSelectedChip() || (catSelect && catSelect.value) || (State.categories[0] && State.categories[0].id) || "otros";

    if (!desc || !(amountVal > 0) || !dateVal) {
      if (errBox) errBox.textContent = "⚠️ Completa la descripción, un importe mayor a 0 y una fecha válida.";
      return;
    }

    if (errBox) errBox.textContent = "";
    const amount = Math.round(amountVal * 100) / 100;

    // Modo Edición
    if (getEditingId()) {
      const target = State.expenses.find((x) => x.id === getEditingId());
      if (target) Object.assign(target, { desc, amount, cat: catVal, date: dateVal });
      setEditingId(null);

      const editBanner = $("edit-banner");
      if (editBanner) editBanner.hidden = true;
      const addBtn = $("add");
      if (addBtn) addBtn.textContent = "＋ Añadir Gasto";
      const recLabel = $("rec") && $("rec").closest("label");
      if (recLabel) recLabel.hidden = false;
      if ($("rec")) $("rec").checked = false;
      if ($("err")) $("err").textContent = "";
      descInput.value = "";
      amtInput.value = "";
      dateInput.value = today();
      setCurrentMonth(dateVal.slice(0, 7));
      persistAndNotify();
      renderAll();
      showToast(`Gasto «${desc}» actualizado`, "success", "✏️");
      return;
    }

    // Modo Alta nueva
    State.expenses.push({ id: uid(), desc, amount, cat: catVal, date: dateVal });

    let recurringNote = "";
    if (recCheckbox && recCheckbox.checked) {
      const expMonth = dateVal.slice(0, 7);
      const nowMonth = ymOf(new Date());
      const startMonth = expMonth > nowMonth ? expMonth : nowMonth;
      State.recurring.push({
        id: uid(),
        desc,
        amount,
        cat: catVal,
        day: Number(dateVal.slice(8)),
        from: startMonth,
        done: expMonth === startMonth ? [expMonth] : []
      });
      recCheckbox.checked = false;
      const res = Recurring.apply();
      recurringNote =
        expMonth < nowMonth
          ? ` Se repetirá cada mes desde ${Chart.getMonthName(startMonth).toLowerCase()}.`
          : " Se repetirá cada mes.";
      if (res.added > 0) recurringNote += " Ya se añadió el de este mes.";
    }

    setCurrentMonth(dateVal.slice(0, 7));
    descInput.value = "";
    amtInput.value = "";
    descInput.focus();

    persistAndNotify();
    renderAll();
    showToast(`¡Gasto de ${formatCurrency(amount)} añadido!${recurringNote}`, "success", "🎉");
  }

  const addBtn = $("add");
  if (addBtn) addBtn.onclick = handleAddExpense;

  const cancelEditBtn = $("cancel-edit");
  if (cancelEditBtn) {
    cancelEditBtn.onclick = () => {
      setEditingId(null);
      const editBanner = $("edit-banner");
      if (editBanner) editBanner.hidden = true;
      const bannerText = $("edit-banner-text");
      if (bannerText) bannerText.textContent = "";
      if (addBtn) addBtn.textContent = "＋ Añadir Gasto";
      const recEl = $("rec");
      const recLabel = recEl && recEl.closest("label");
      if (recLabel) recLabel.hidden = false;
      if (recEl) recEl.checked = false;
      if ($("err")) $("err").textContent = "";
      if ($("desc")) $("desc").value = "";
      if ($("amt")) $("amt").value = "";
      if (dateEl) dateEl.value = today();
    };
  }

  ["desc", "amt", "date"].forEach((id) => {
    const el = $(id);
    if (el) el.addEventListener("keydown", (e) => { if (e.key === "Enter") handleAddExpense(); });
  });

  initMovementsForm._selectCategory = selectCategory;
  initMovementsForm._refreshCategories = () => refreshMovementsCategories(State.categories, getSelectedChip, selectCategory);
}

/**
 * Pone el formulario en modo edición para un gasto existente.
 */
export function setEditMode(expense, { today, getSelectedChip, setSelectedChip, selectCategory }) {
  const editBanner = document.getElementById("edit-banner");
  const editBannerText = document.getElementById("edit-banner-text");
  const addBtn = document.getElementById("add");
  const recEl = document.getElementById("rec");
  const recLabel = recEl && recEl.closest("label");
  const errBox = document.getElementById("err");

  if (editBanner) editBanner.hidden = !expense;
  if (editBannerText) editBannerText.textContent = expense ? `✏️ Editando «${expense.desc}»` : "";
  if (addBtn) addBtn.textContent = expense ? "💾 Guardar cambios" : "＋ Añadir Gasto";
  if (recLabel) recLabel.hidden = !!expense;
  if (recEl) recEl.checked = false;
  if (errBox) errBox.textContent = "";

  if (expense) {
    const descEl = document.getElementById("desc");
    const amtEl = document.getElementById("amt");
    const dateEl = document.getElementById("date");
    if (descEl) descEl.value = expense.desc;
    if (amtEl) amtEl.value = String(expense.amount).replace(".", ",");
    if (dateEl) dateEl.value = expense.date;
    if (selectCategory) selectCategory(expense.cat);
  } else {
    const descEl = document.getElementById("desc");
    const amtEl = document.getElementById("amt");
    const dateEl = document.getElementById("date");
    if (descEl) descEl.value = "";
    if (amtEl) amtEl.value = "";
    if (dateEl) dateEl.value = today();
  }

  return expense ? expense.id : null;
}
