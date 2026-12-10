/**
 * ============================================================================
 * Spendly - Motor de Visualización y Gráfico de Evolución (SVG)
 * ES Module — Adaptado para categorías personalizadas dinámicas
 * ============================================================================
 */

"use strict";

import { State, ymOf, shiftMonth, formatCurrency, LOCALE, getCategoryById } from "./state.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgElement(tag, attrs = {}, parent = null, textContent = null) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value);
  }
  if (textContent !== null) {
    el.textContent = textContent;
  }
  if (parent) {
    parent.appendChild(el);
  }
  return el;
}

export function getMonthName(monthStr) {
  const [y, mo] = monthStr.split("-").map(Number);
  const date = new Date(y, mo - 1, 1);
  const name = date.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function getLastMonths(count) {
  const current = ymOf(new Date());
  const list = [];
  for (let i = count - 1; i >= 0; i--) {
    list.push(shiftMonth(current, -i));
  }
  return list;
}

/**
 * Renderiza el gráfico de barras apiladas SVG con estética moderna y categorías dinámicas
 */
export function renderEvolution(options) {
  const {
    chartContainer,
    statsContainer,
    legendContainer,
    movementContainer,
    rangeMonths = 6,
    currentSelectedMonth,
    onSelectMonth
  } = options;

  if (!chartContainer || !statsContainer || !legendContainer || !movementContainer) return;

  chartContainer.replaceChildren();
  statsContainer.replaceChildren();
  legendContainer.replaceChildren();
  movementContainer.textContent = "";

  const months = getLastMonths(rangeMonths);
  const categories = Array.isArray(State.categories) ? State.categories : [];
  const knownIds = new Set(categories.map((c) => c.id));
  let hasLegacyOther = false;

  // Totales por ID de categoría por mes (agrupa IDs huérfanos en categoría neutra)
  const monthSet = new Set(months);
  const monthlyMap = Object.fromEntries(months.map((m) => [m, {}]));
  State.expenses.forEach((e) => {
    const m = e.date.slice(0, 7);
    if (!monthSet.has(m)) return;
    const catKey = knownIds.has(e.cat) ? e.cat : "__legacy_other__";
    if (catKey === "__legacy_other__") hasLegacyOther = true;
    monthlyMap[m][catKey] = (monthlyMap[m][catKey] || 0) + Number(e.amount);
  });

  const chartCategories = hasLegacyOther
    ? [...categories, { id: "__legacy_other__", name: "Otros (histórico)", icon: "📦", color: "#64748b" }]
    : categories;

  const monthlyByCategory = months.map((m) => monthlyMap[m]);

  const monthlyTotals = monthlyByCategory.map((cats) =>
    Object.values(cats).reduce((sum, val) => sum + val, 0)
  );

  if (!monthlyTotals.some((t) => t > 0)) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "empty";
    emptyDiv.textContent = "📈 Aún no hay suficientes datos registrados para comparar evolución.";
    chartContainer.appendChild(emptyDiv);
    return;
  }

  const containerWidth = chartContainer.clientWidth || 600;
  const height = 250;
  const marginLeft = 50;
  const marginBottom = 32;
  const marginTop = 20;
  const plotWidth = containerWidth - marginLeft - 10;
  const plotHeight = height - marginBottom - marginTop;

  const maxVal = Math.max(...monthlyTotals, Number(State.budget) || 0) * 1.12;
  const getY = (val) => marginTop + plotHeight - (val / maxVal) * plotHeight;

  const compactFmt = new Intl.NumberFormat(LOCALE, {
    notation: "compact",
    maximumFractionDigits: 1
  });

  const svg = createSvgElement(
    "svg",
    {
      viewBox: `0 0 ${containerWidth} ${height}`,
      width: "100%",
      height: height,
      role: "img",
      "aria-label": "Gráfico de evolución de gastos mensuales",
      style: "overflow: visible; font-family: inherit;"
    },
    chartContainer
  );

  // Líneas guía horizontales
  [0, 0.5, 1].forEach((factor) => {
    const val = (maxVal / 1.12) * factor;
    const yPos = getY(val);
    createSvgElement(
      "line",
      {
        x1: marginLeft,
        x2: containerWidth - 4,
        y1: yPos,
        y2: yPos,
        stroke: "var(--bd)",
        "stroke-dasharray": factor === 0 ? "none" : "3 3",
        "stroke-width": "1"
      },
      svg
    );
    createSvgElement(
      "text",
      {
        x: marginLeft - 8,
        y: yPos + 4,
        "text-anchor": "end",
        "font-size": "11",
        style: "fill: var(--mut); font-weight: 500; font-variant-numeric: tabular-nums;"
      },
      svg,
      compactFmt.format(val)
    );
  });

  const stepWidth = plotWidth / months.length;
  const barWidth = Math.min(48, stepWidth * 0.65);

  // Barras mensuales
  months.forEach((m, idx) => {
    const isCurrent = m === currentSelectedMonth;
    const group = createSvgElement(
      "g",
      {
        style: "cursor: pointer; transition: transform 0.2s;",
        role: "button",
        tabindex: "0",
        "aria-label": `Ver mes ${getMonthName(m)}: ${formatCurrency(monthlyTotals[idx])}`
      },
      svg
    );

    const centerX = marginLeft + idx * stepWidth + stepWidth / 2;
    const barX = centerX - barWidth / 2;

    const navigateToMonth = () => {
      if (onSelectMonth) onSelectMonth(m);
    };

    group.addEventListener("click", navigateToMonth);
    group.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        navigateToMonth();
      }
    });

    let currentY = marginTop + plotHeight;

    // Segmentos por categoría apilados
    chartCategories.forEach((cat) => {
      const amt = monthlyByCategory[idx][cat.id] || 0;
      if (amt <= 0) return;

      const segHeight = (amt / maxVal) * plotHeight;
      currentY -= segHeight;

      createSvgElement(
        "rect",
        {
          x: barX,
          y: currentY,
          width: barWidth,
          height: Math.max(1, segHeight),
          fill: cat.color || "#64748b",
          opacity: isCurrent ? "1" : "0.75",
          rx: "2"
        },
        group
      );
    });

    // Marco o indicador del mes activo
    if (isCurrent) {
      createSvgElement(
        "rect",
        {
          x: barX - 3,
          y: getY(monthlyTotals[idx]) - 4,
          width: barWidth + 6,
          height: (monthlyTotals[idx] / maxVal) * plotHeight + 6,
          fill: "none",
          stroke: "var(--accent)",
          "stroke-width": "2",
          rx: "4"
        },
        group
      );
    }

    // Etiqueta del mes (Eje X)
    const labelY = height - 10;
    const shortLabel = m.slice(5) + "/" + m.slice(2, 4);
    createSvgElement(
      "text",
      {
        x: centerX,
        y: labelY,
        "text-anchor": "middle",
        "font-size": "11",
        "font-weight": isCurrent ? "700" : "500",
        style: isCurrent ? "fill: var(--accent);" : "fill: var(--mut);"
      },
      group,
      shortLabel
    );

    // Etiqueta con importe sobre la barra si hay gasto
    if (monthlyTotals[idx] > 0) {
      createSvgElement(
        "text",
        {
          x: centerX,
          y: getY(monthlyTotals[idx]) - 6,
          "text-anchor": "middle",
          "font-size": "10",
          "font-weight": "600",
          style: isCurrent ? "fill: var(--tx);" : "fill: var(--mut);"
        },
        group,
        compactFmt.format(monthlyTotals[idx])
      );
    }
  });

  // Línea de Presupuesto de referencia (si está definido)
  const budgetVal = Number(State.budget) || 0;
  if (budgetVal > 0) {
    const budgetY = getY(budgetVal);
    createSvgElement(
      "line",
      {
        x1: marginLeft,
        x2: containerWidth - 4,
        y1: budgetY,
        y2: budgetY,
        stroke: "var(--warn)",
        "stroke-width": "1.5",
        "stroke-dasharray": "4 2"
      },
      svg
    );
    createSvgElement(
      "text",
      {
        x: containerWidth - 6,
        y: budgetY - 4,
        "text-anchor": "end",
        "font-size": "11",
        "font-weight": "600",
        style: "fill: var(--warn);"
      },
      svg,
      "🎯 Presupuesto"
    );
  }

  // Leyenda de categorías con iconos
  const legFrag = document.createDocumentFragment();
  chartCategories.forEach((cat) => {
    const hasData = monthlyByCategory.some((monthCats) => (monthCats[cat.id] || 0) > 0);
    if (hasData) {
      const item = document.createElement("span");
      item.className = "badge-pill";
      item.style.borderColor = (cat.color || "#64748b") + "44";
      item.style.backgroundColor = (cat.color || "#64748b") + "18";
      item.style.color = "var(--tx)";

      const dot = document.createElement("span");
      dot.textContent = cat.icon || "🏷️";
      dot.style.fontSize = "13px";

      item.appendChild(dot);
      item.appendChild(document.createTextNode(cat.name));
      legFrag.appendChild(item);
    }
  });
  legendContainer.appendChild(legFrag);

  // Tarjetas de Estadísticas visuales
  const addStatCard = (label, value, subtext, icon) => {
    const card = document.createElement("div");
    card.className = "st";

    const headerRow = document.createElement("div");
    headerRow.style.display = "flex";
    headerRow.style.justifyContent = "space-between";
    headerRow.style.alignItems = "center";

    const lbl = document.createElement("div");
    lbl.className = "lbl";
    lbl.textContent = label;

    const iconSpan = document.createElement("span");
    iconSpan.textContent = icon || "📊";
    iconSpan.style.fontSize = "14px";

    headerRow.appendChild(lbl);
    headerRow.appendChild(iconSpan);

    const val = document.createElement("b");
    val.textContent = value;

    card.appendChild(headerRow);
    card.appendChild(val);

    if (subtext) {
      const sub = document.createElement("div");
      sub.className = "sub";
      sub.textContent = subtext;
      card.appendChild(sub);
    }
    statsContainer.appendChild(card);
  };

  const completedMonths = months
    .slice(0, -1)
    .map((m, i) => ({ month: m, total: monthlyTotals[i] }))
    .filter((x) => x.total > 0);

  if (completedMonths.length > 0) {
    const totalSum = completedMonths.reduce((acc, curr) => acc + curr.total, 0);
    const average = totalSum / completedMonths.length;
    const highest = completedMonths.reduce((a, b) => (b.total > a.total ? b : a));
    const lowest = completedMonths.reduce((a, b) => (b.total < a.total ? b : a));

    addStatCard("Media mensual", formatCurrency(average), "Meses completos", "⚖️");
    addStatCard("Mes más alto", formatCurrency(highest.total), getMonthName(highest.month), "🔥");
    addStatCard("Mes más bajo", formatCurrency(lowest.total), getMonthName(lowest.month), "✨");

    const last3 = completedMonths.slice(-3);
    const prev3 = completedMonths.slice(-6, -3);

    if (prev3.length > 0) {
      const avgLast3 = last3.reduce((s, x) => s + x.total, 0) / last3.length;
      const avgPrev3 = prev3.reduce((s, x) => s + x.total, 0) / prev3.length;
      const diffPercent = Math.round(((avgLast3 - avgPrev3) / avgPrev3) * 100);
      addStatCard(
        "Tendencia",
        (diffPercent >= 0 ? "+" : "") + diffPercent + " %",
        "Últimos 3 meses vs anteriores",
        diffPercent > 0 ? "📈" : "📉"
      );
    }
  } else {
    addStatCard("Meses completos", "—", "Aún no hay ningún mes cerrado con datos", "ℹ️");
  }

  // Variaciones destacadas
  const totalCount = months.length;
  if (totalCount > 2 && monthlyTotals[totalCount - 2] > 0 && monthlyTotals[totalCount - 3] > 0) {
    const lastClosed = monthlyByCategory[totalCount - 2];
    const prevClosed = monthlyByCategory[totalCount - 3];

    const categoryDiffs = chartCategories.map((cat) => ({
      cat: cat.name,
      icon: cat.icon || "🏷️",
      diff: (lastClosed[cat.id] || 0) - (prevClosed[cat.id] || 0)
    })).sort((a, b) => b.diff - a.diff);

    const topIncrease = categoryDiffs[0];
    const topDecrease = categoryDiffs[categoryDiffs.length - 1];
    const insights = [];

    if (topIncrease && topIncrease.diff > 0) {
      insights.push(`subió sobre todo ${topIncrease.icon} ${topIncrease.cat} (+${formatCurrency(topIncrease.diff)})`);
    }
    if (topDecrease && topDecrease.diff < 0) {
      insights.push(`bajó sobre todo ${topDecrease.icon} ${topDecrease.cat} (${formatCurrency(topDecrease.diff)})`);
    }

    if (insights.length > 0) {
      movementContainer.textContent = `💡 En ${getMonthName(months[totalCount - 2])} frente a ${getMonthName(
        months[totalCount - 3]
      )}: ${insights.join(" y ")}.`;
    }
  }
}
