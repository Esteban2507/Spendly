import test from "node:test";
import assert from "node:assert/strict";

import {
  parseAmount,
  sanitizeState,
  sanitizeCsvCell,
  sanitizeCsvText,
  uid,
  pad,
  ymOf,
  today,
  shiftMonth,
  normalizeText,
  sumExpenses,
  formatCurrency,
  detectDefaultCurrency,
  DEFAULT_CATEGORIES,
  DATA_VERSION,
  getCategoryById,
  getCategoryName,
  addCategory,
  updateCategory,
  deleteCategory,
  resetDefaultCategories,
  State
} from "../js/core/state.js";

test("parseAmount parses diverse number formats correctly", () => {
  // Formato europeo con punto de miles y coma decimal
  assert.equal(parseAmount("1.234,50"), 1234.5);
  assert.equal(parseAmount("24,5"), 24.5);
  assert.equal(parseAmount("0,50"), 0.5);

  // Formato anglosajón con coma de miles y punto decimal
  assert.equal(parseAmount("1,234.50"), 1234.5);
  assert.equal(parseAmount("24.50"), 24.5);

  // Con símbolos monetarios y espacios
  assert.equal(parseAmount("$ 1.234"), 1234);
  assert.equal(parseAmount("€ 99,99"), 99.99);

  // Enteros con separador de miles (3 dígitos al final)
  assert.equal(parseAmount("1.234"), 1234);

  // Casos inválidos
  assert.ok(Number.isNaN(parseAmount("")));
  assert.ok(Number.isNaN(parseAmount("abc")));
  assert.ok(Number.isNaN(parseAmount(null)));
  assert.ok(Number.isNaN(parseAmount(undefined)));
});

test("sanitizeState cleans and validates raw state structures", () => {
  const rawCorrupt = {
    expenses: [
      { id: "e1", desc: "Supermercado", amount: 45.5, cat: "Comida", date: "2026-11-15" },
      { id: "e2", desc: "Inválido negativo", amount: -20, cat: "Ocio", date: "2026-11-16" },
      { id: "e3", desc: "Fecha inválida", amount: 10, cat: "Otros", date: "fecha-mala" },
      null,
      { desc: "Sin id", amount: 12.3, cat: "Comida", date: "2026-11-17" }
    ],
    recurring: [
      { id: "r1", desc: "Alquiler", amount: 500, cat: "Vivienda", day: 5, from: "2026-01" },
      { id: "r2", desc: "Inválido día", amount: 100, cat: "Otros", day: 45, from: "2026-01" }
    ],
    budget: -50,
    currency: "XYZ"
  };

  const sanitized = sanitizeState(rawCorrupt);

  // Solo deben sobrevivir los 2 gastos válidos
  assert.equal(sanitized.expenses.length, 2);
  assert.equal(sanitized.expenses[0].desc, "Supermercado");
  assert.equal(sanitized.expenses[0].amount, 45.5);
  assert.ok(sanitized.expenses[1].id); // Generó ID para el que no tenía

  // 1 regla recurrente válida
  assert.equal(sanitized.recurring.length, 1);
  assert.equal(sanitized.recurring[0].desc, "Alquiler");

  // Presupuesto no puede ser negativo
  assert.equal(sanitized.budget, 0);

  // Divisa desconocida vuelve a la detectada o defecto (EUR)
  assert.ok(["EUR", "USD", "ARS", "MXN", "COP", "CLP", "GBP", "UYU", "PEN"].includes(sanitized.currency));

  // Contador de registros descartados
  assert.equal(sanitized.dropped, 4);
});

test("CSV sanitization prevents formula injection (OWASP) and escapes quotes", () => {
  // Comienzo con fórmula =
  const formula1 = sanitizeCsvCell("=SUM(A1:B1)");
  assert.equal(formula1, "\"'=SUM(A1:B1)\"");

  // Comienzo con +, -, @
  assert.equal(sanitizeCsvCell("+123456"), "\"' +123456\"".replace(" ", ""));
  assert.equal(sanitizeCsvCell("-cmd|'/C calc'!A0"), "\"' -cmd|'/C calc'!A0\"".replace(" ", ""));
  assert.equal(sanitizeCsvCell("@SUM(A1)"), "\"' @SUM(A1)\"".replace(" ", ""));

  // Comienzo con tabulador o retorno de carro
  assert.equal(sanitizeCsvCell("\ttext"), "\"'\ttext\"");
  assert.equal(sanitizeCsvCell("\rtext"), "\"'\rtext\"");

  // Escapado de comillas dobles
  assert.equal(sanitizeCsvCell('Café "El Molino"'), '"Café ""El Molino"""');

  // Columna numérica: respeta números negativos y no antepone '
  assert.equal(sanitizeCsvCell("-150.50", true), "-150.50");
  assert.equal(sanitizeCsvCell(250.75, true), "250.75");
});

test("Date and text utility functions work as expected", () => {
  assert.equal(pad(5), "05");
  assert.equal(pad(12), "12");

  const testDate = new Date(2026, 10, 21); // Noviembre 2026
  assert.equal(ymOf(testDate), "2026-11");

  assert.equal(shiftMonth("2026-11", 1), "2026-12");
  assert.equal(shiftMonth("2026-11", -1), "2026-10");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");

  assert.equal(normalizeText("Café & Té  Árbol!"), "cafe te arbol");

  const expenses = [{ amount: 10.5 }, { amount: 20 }, { amount: 5.25 }];
  assert.equal(sumExpenses(expenses), 35.75);
});

test("sanitizeState migrates v2 state to v3 with stable category IDs", () => {
  const legacyV2State = {
    version: 2,
    expenses: [
      { id: "e1", desc: "Supermercado", amount: 45.5, cat: "Comida", date: "2026-11-15" },
      { id: "e2", desc: "Metro", amount: 2.5, cat: "Transporte", date: "2026-11-16" },
      { id: "e3", desc: "Categoría desconocida antigua", amount: 10, cat: "Inexistente", date: "2026-11-17" }
    ],
    recurring: [
      { id: "r1", desc: "Alquiler", amount: 500, cat: "Vivienda", day: 5, from: "2026-01" },
      { id: "r2", desc: "Gimnasio", amount: 30, cat: "Salud", day: 1, from: "2026-01" }
    ],
    budget: 1200,
    currency: "EUR"
  };

  const migrated = sanitizeState(legacyV2State);

  assert.equal(migrated.version, 3);
  assert.ok(Array.isArray(migrated.categories));
  assert.equal(migrated.categories.length, DEFAULT_CATEGORIES.length);

  // Comprueba que los nombres legados se migraron a sus IDs estables en minúsculas
  assert.equal(migrated.expenses[0].cat, "comida");
  assert.equal(migrated.expenses[1].cat, "transporte");
  // Categoría desconocida hace fallback seguro a "otros"
  assert.equal(migrated.expenses[2].cat, "otros");

  assert.equal(migrated.recurring[0].cat, "vivienda");
  assert.equal(migrated.recurring[1].cat, "salud");
});

test("Category CRUD operations: add, update, delete with reassignment, and cannot delete last", () => {
  // Reiniciar estado con categorías por defecto
  resetDefaultCategories();
  const initialCount = State.categories.length;

  // 1. Alta de categoría
  const newCat = addCategory({ name: "Mascotas", icon: "🐾", color: "#f97316" });
  assert.equal(newCat.name, "Mascotas");
  assert.equal(newCat.icon, "🐾");
  assert.equal(newCat.color, "#f97316");
  assert.ok(newCat.id);
  assert.equal(State.categories.length, initialCount + 1);

  // Validación de duplicados (insensible a mayúsculas y acentos)
  assert.throws(() => {
    addCategory({ name: "máscotas", icon: "🐶", color: "#f97316" });
  }, /Ya existe una categoría/);

  // Validación de nombre vacío
  assert.throws(() => {
    addCategory({ name: "   ", icon: "❓", color: "#f97316" });
  }, /no puede estar vacío/);

  // 2. Edición de categoría
  const updated = updateCategory(newCat.id, { name: "Animales", icon: "🐱", color: "#14b8a6" });
  assert.equal(updated.name, "Animales");
  assert.equal(updated.icon, "🐱");
  assert.equal(updated.color, "#14b8a6");
  assert.equal(getCategoryName(newCat.id), "Animales");

  // Validación de colisión en edición
  assert.throws(() => {
    updateCategory(newCat.id, { name: "Comida" });
  }, /Ya existe otra categoría/);

  // 3. Reasignación de gastos y reglas al eliminar
  State.expenses = [
    { id: "e10", desc: "Comida gato", amount: 15, cat: newCat.id, date: "2026-11-20" },
    { id: "e11", desc: "Cine", amount: 12, cat: "ocio", date: "2026-11-21" }
  ];
  State.recurring = [
    { id: "r10", desc: "Vet mensual", amount: 50, cat: newCat.id, day: 10, from: "2026-01", done: [] }
  ];

  deleteCategory(newCat.id, "otros");
  assert.ok(!State.categories.some((c) => c.id === newCat.id));
  assert.equal(State.expenses[0].cat, "otros");
  assert.equal(State.expenses[1].cat, "ocio");
  assert.equal(State.recurring[0].cat, "otros");

  // 4. No permitir eliminar la última categoría
  State.categories = [{ id: "unica", name: "Única", icon: "⭐", color: "#00E5BC", budget: 0 }];
  assert.throws(() => {
    deleteCategory("unica");
  }, /No puedes eliminar la única categoría restante/);

  // 5. Restaurar por defecto
  resetDefaultCategories();
  assert.equal(State.categories.length, DEFAULT_CATEGORIES.length);
  assert.equal(State.categories[0].id, "comida");
});
