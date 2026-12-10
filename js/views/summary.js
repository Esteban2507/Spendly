/**
 * Vista: Resumen / Dashboard
 * Renderiza la tarjeta hero, desglose por categorías, barra de presupuesto y evolución.
 */

import { getCategoryById } from "../core/state.js";

function createElement(tag, className, textContent) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (textContent !== undefined && textContent !== null) el.textContent = textContent;
  return el;
}

const $ = id => document.getElementById(id);

/**
 * Renderiza toda la sección de resumen:
 * hero card, categorías, barra de presupuesto y evolución.
 */
export function renderSummary({
  currentMonth, totalSpent, prevTotal, monthExpenses,
  State, formatCurrency, Chart, showToast,
  evolutionRange, setCurrentMonth, renderAll
}) {
  const [y, mo] = currentMonth.split('-').map(Number);

  // ── Tarjeta Hero ───────────────────────────────────────────────────────────
  $('hero-total').textContent = formatCurrency(totalSpent);

  const heroDelta = $('hero-delta');
  if (prevTotal > 0) {
    const p = Math.round(((totalSpent - prevTotal) / prevTotal) * 100);
    heroDelta.textContent = `${p >= 0 ? '+' : ''}${p} % frente al mes anterior`;
    heroDelta.style.background = p > 0 ? 'rgba(239, 68, 68, 0.25)' : 'rgba(16, 185, 129, 0.25)';
  } else {
    heroDelta.textContent = 'Sin datos de mes anterior';
    heroDelta.style.background = 'rgba(255, 255, 255, 0.18)';
  }

  const budgetVal = Number(State.budget) || 0;
  const remainingBudget = budgetVal - totalSpent;

  const heroBudgetVal = $('hero-metric-budget');
  if (heroBudgetVal) {
    if (budgetVal > 0) {
      heroBudgetVal.textContent = remainingBudget >= 0
        ? `${formatCurrency(remainingBudget)} libre`
        : `${formatCurrency(Math.abs(remainingBudget))} excedido ⚠️`;
    } else {
      heroBudgetVal.textContent = 'Sin definir';
    }
  }

  const now = new Date();
  const isCurrentCalendarMonth = (now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0')) === currentMonth;
  const daysCount = isCurrentCalendarMonth ? Math.max(1, now.getDate()) : new Date(y, mo, 0).getDate();
  const dailyAverage = totalSpent / daysCount;

  const heroDailyVal = $('hero-metric-daily');
  if (heroDailyVal) heroDailyVal.textContent = `${formatCurrency(dailyAverage)} / día`;

  // Categoría top
  const currentExpenses = Array.isArray(monthExpenses)
    ? monthExpenses
    : State.expenses.filter(e => e.date.startsWith(currentMonth));
  const byCategory = {};
  currentExpenses.forEach(e => { byCategory[e.cat] = (byCategory[e.cat] || 0) + Number(e.amount); });
  const sortedCats = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);

  const topCatEl = $('hero-metric-top');
  if (topCatEl) {
    if (sortedCats.length > 0) {
      const [topCatId, topAmt] = sortedCats[0];
      const catObj = getCategoryById(topCatId, State.categories);
      topCatEl.textContent = `${catObj.icon || '•'} ${catObj.name} (${formatCurrency(topAmt)})`;
    } else {
      topCatEl.textContent = 'Ninguna aún';
    }
  }

  // ── Barra de Presupuesto ───────────────────────────────────────────────────
  const bFill = $('bfill');
  const bSub = $('bsub');
  if (bFill && bSub) {
    if (budgetVal > 0) {
      const ratio = totalSpent / budgetVal;
      bFill.style.width = Math.min(100, ratio * 100) + '%';
      bFill.style.background = ratio > 1
        ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
        : ratio > 0.8
          ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
          : 'linear-gradient(135deg, #10b981 0%, #0d9488 100%)';

      if (ratio > 1) {
        bSub.textContent = `🚨 Te has excedido por ${formatCurrency(totalSpent - budgetVal)}`;
        bSub.style.color = 'var(--danger)';
      } else {
        const usedPercent = Math.round(ratio * 100);
        bSub.textContent = `✅ Te quedan ${formatCurrency(remainingBudget)} (${usedPercent} % consumido)`;
        bSub.style.color = 'var(--mut)';
      }
    } else {
      bFill.style.width = '0%';
      bSub.textContent = 'Define un presupuesto para medir tu progreso mensual';
      bSub.style.color = 'var(--mut)';
    }
  }

  // ── Desglose por Categoría ─────────────────────────────────────────────────
  const box = $('cats');
  if (box) {
    box.replaceChildren();
    if (sortedCats.length === 0) {
      box.appendChild(createElement('div', 'empty', '✨ No hay gastos registrados en este mes.'));
    } else {
      const frag = document.createDocumentFragment();
      sortedCats.forEach(([catId, amount]) => {
        const row = createElement('div', 'cat-item');
        const catObj = getCategoryById(catId, State.categories);
        const color = catObj.color || '#888';
        const icon = catObj.icon || '•';
        const displayName = catObj.name || catId;

        const nameCol = createElement('div', 'cat-name-box');
        const avatar = createElement('div', 'cat-avatar', icon);
        avatar.style.backgroundColor = color + '20';
        avatar.style.color = color;
        nameCol.appendChild(avatar);
        nameCol.appendChild(document.createTextNode(displayName));

        const barCol = createElement('div', 'cat-progress-bar');
        const barFill = document.createElement('i');
        const pct = totalSpent > 0 ? (amount / totalSpent) * 100 : 0;
        barFill.style.width = `${pct}%`;
        barFill.style.backgroundColor = color;
        barCol.appendChild(barFill);

        const amtCol = createElement('div', 'amt', formatCurrency(amount));

        row.appendChild(nameCol);
        row.appendChild(barCol);
        row.appendChild(amtCol);
        frag.appendChild(row);
      });
      box.appendChild(frag);
    }
  }

  // ── Evolución ──────────────────────────────────────────────────────────────
  Chart.render({
    chartContainer: $('evo'),
    statsContainer: $('evostats'),
    legendContainer: $('evoleg'),
    movementContainer: $('evomove'),
    rangeMonths: evolutionRange,
    currentSelectedMonth: currentMonth,
    onSelectMonth: m => {
      setCurrentMonth(m);
      renderAll();
      showToast(`Viendo datos de ${Chart.getMonthName(m)}`, 'info', '📅');
    }
  });
}

/**
 * Inicializa los eventos de la sección resumen:
 * selector de rango, botón CSV evolución, resize.
 */
export function initSummaryEvents({
  getEvolutionRange, setEvolutionRange,
  getCurrentMonth, setCurrentMonth,
  renderAll, showToast,
  exportEvolutionCsv, Chart
}) {
  const rangeEl = document.getElementById('range');
  if (rangeEl) {
    rangeEl.onchange = () => {
      setEvolutionRange(Number(rangeEl.value) || 6);
    };
  }

  const csvEvoBtn = document.getElementById('csvevo');
  if (csvEvoBtn) {
    csvEvoBtn.onclick = () => {
      const months = Chart.getLastMonths(getEvolutionRange());
      exportEvolutionCsv(months).then(r => {
        if (r !== 'cancelled') showToast(r === 'shared' ? 'CSV de evolución compartido' : 'CSV de evolución descargado', 'success', '📥');
      });
    };
  }

  let resizeTimer;
  let lastEvoWidth = $('evo')?.clientWidth || 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const summaryTab = $('tab-summary');
      const evoEl = $('evo');
      if (!summaryTab || !summaryTab.classList.contains('active') || !evoEl) return;
      const w = evoEl.clientWidth || 0;
      if (w > 0 && w !== lastEvoWidth) {
        lastEvoWidth = w;
        Chart.render({
          chartContainer: evoEl,
          statsContainer: $('evostats'),
          legendContainer: $('evoleg'),
          movementContainer: $('evomove'),
          rangeMonths: getEvolutionRange(),
          currentSelectedMonth: getCurrentMonth(),
          onSelectMonth: m => {
            setCurrentMonth(m);
            renderAll();
            showToast(`Viendo datos de ${Chart.getMonthName(m)}`, 'info', '📅');
          }
        });
      }
    }, 150);
  });
}
