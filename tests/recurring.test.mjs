import test from "node:test";
import assert from "node:assert/strict";

import { State, applyState, ymOf, today, shiftMonth } from "../js/core/state.js";
import { applyRecurring, detectRecurring } from "../js/core/recurring.js";

test("applyRecurring creates pending monthly expenses without duplicating", () => {
  // Limpiar estado
  applyState({
    expenses: [],
    recurring: [
      {
        id: "r-gym",
        desc: "Gimnasio",
        amount: 30,
        cat: "Salud",
        day: 1, // día 1 de cada mes
        from: ymOf(new Date()),
        done: []
      }
    ],
    dismissed: [],
    budget: 0,
    currency: "EUR"
  });

  const res1 = applyRecurring();
  assert.equal(res1.changed, true);
  assert.equal(res1.added, 1);
  assert.equal(State.expenses.length, 1);
  assert.equal(State.expenses[0].desc, "Gimnasio");
  assert.equal(State.expenses[0].amount, 30);
  assert.equal(State.expenses[0].rid, "r-gym");

  // Segunda ejecución no debe duplicar el gasto
  const res2 = applyRecurring();
  assert.equal(res2.added, 0);
  assert.equal(State.expenses.length, 1);
});

test("detectRecurring finds candidate recurring expenses with similar amounts across 3+ months", () => {
  const currentYM = ymOf(new Date());
  const m1 = shiftMonth(currentYM, -2);
  const m2 = shiftMonth(currentYM, -1);
  const m3 = currentYM;

  applyState({
    expenses: [
      { id: "e1", desc: "Spotify Premium", amount: 10.99, cat: "Suscripciones", date: `${m1}-10` },
      { id: "e2", desc: "Spotify Premium", amount: 10.99, cat: "Suscripciones", date: `${m2}-11` },
      { id: "e3", desc: "Spotify Premium", amount: 10.99, cat: "Suscripciones", date: `${m3}-10` },
      // Gasto esporádico que no califica (solo 1 mes)
      { id: "e4", desc: "Zapatillas", amount: 80, cat: "Compras", date: `${m3}-15` }
    ],
    recurring: [],
    dismissed: [],
    budget: 0,
    currency: "EUR"
  });

  const suggestions = detectRecurring();
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].desc, "Spotify Premium");
  assert.equal(suggestions[0].cat, "Suscripciones");
  assert.equal(suggestions[0].amount, 10.99);
  assert.equal(suggestions[0].months, 3);
});
