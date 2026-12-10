/**
 * ============================================================================
 * Vista: Gastos Recurrentes
 * ES Module — Suggestions and active recurring rules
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
 * Renderiza la sección de gastos recurrentes (sugerencias detectadas y reglas activas).
 */
export function renderRecurring({
  State,
  formatCurrency,
  uid,
  ymOf,
  Recurring,
  persistAndNotify,
  renderAll,
  showToast
}) {
  const sugBox = $("sug");
  const listBox = $("rlist");
  if (!sugBox || !listBox) return;

  sugBox.replaceChildren();
  listBox.replaceChildren();

  const suggestions = Recurring ? Recurring.detect() : [];
  const sugFrag = document.createDocumentFragment();
  const listFrag = document.createDocumentFragment();

  suggestions.forEach((sug) => {
    const row = createElement("div", "sg");
    const catObj = getCategoryById(sug.cat, State.categories);
    const icon = catObj.icon || "•";
    const catName = catObj.name || sug.cat;
    const msg = createElement(
      "div",
      null,
      `💡 ¿"${sug.desc}" (${icon} ${catName}) es un gasto mensual fijo? Ha ocurrido ${sug.months} meses seguidos, aprox. ${formatCurrency(
        sug.amount
      )} hacia el día ${sug.day}.`
    );

    const actions = createElement("div", "row");
    const btnYes = createElement("button", "pri", "Sí, repetir cada mes");
    const btnNo = createElement("button", null, "Descartar");

    btnYes.onclick = () => {
      State.recurring.push({
        id: uid(),
        desc: sug.desc,
        amount: sug.amount,
        cat: sug.cat,
        day: sug.day,
        from: ymOf(new Date()),
        done: []
      });
      if (Recurring) Recurring.apply();
      persistAndNotify();
      renderAll();
      showToast(`"${sug.desc}" añadido a gastos recurrentes`, "success", "🔄");
    };

    btnNo.onclick = () => {
      State.dismissed.push(sug.key);
      persistAndNotify();
      renderAll();
      showToast("Sugerencia descartada", "info", "👍");
    };

    actions.appendChild(btnYes);
    actions.appendChild(btnNo);
    row.appendChild(msg);
    row.appendChild(actions);
    sugFrag.appendChild(row);
  });
  sugBox.appendChild(sugFrag);

  State.recurring.forEach((rule) => {
    const row = createElement("div", "rr");
    const catObj = getCategoryById(rule.cat, State.categories);
    const icon = catObj.icon || "•";
    const catName = catObj.name || rule.cat;
    const info = createElement("div", "g");
    info.appendChild(createElement("div", "t", `${icon} ${rule.desc}`));
    info.appendChild(
      createElement("div", "sub", `Día ${rule.day} de cada mes · ${catName}`)
    );

    const amountInput = document.createElement("input");
    amountInput.type = "number";
    amountInput.min = "0";
    amountInput.step = "0.01";
    amountInput.value = rule.amount;
    amountInput.style.width = "105px";

    amountInput.onchange = () => {
      const val = parseFloat(amountInput.value);
      if (val > 0) {
        rule.amount = Math.round(val * 100) / 100;
        persistAndNotify();
        showToast(`Importe de "${rule.desc}" actualizado`, "success");
      } else {
        amountInput.value = rule.amount;
      }
    };

    const cancelBtn = createElement("button", null, "Dejar de repetir");
    cancelBtn.onclick = () => {
      State.recurring = State.recurring.filter((r) => r.id !== rule.id);
      persistAndNotify();
      renderAll();
      showToast(`Se canceló la regla recurrente de "${rule.desc}"`, "info");
    };

    row.appendChild(info);
    row.appendChild(amountInput);
    row.appendChild(cancelBtn);
    listFrag.appendChild(row);
  });
  listBox.appendChild(listFrag);

  if (suggestions.length === 0 && State.recurring.length === 0) {
    listBox.appendChild(
      createElement(
        "div",
        "empty",
        "🌟 No tienes gastos recurrentes activos. Marca «Repetir cada mes» al registrar un gasto (como alquiler o internet) para automatizarlo."
      )
    );
  }
}
