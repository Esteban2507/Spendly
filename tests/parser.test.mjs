import test from "node:test";
import assert from "node:assert/strict";

import { CATS, DEFAULT_CATEGORIES } from "../js/core/state.js";
import { parseReceiptText, sanitizeCsvCell } from "../js/scanner/parser.js";

test("parseReceiptText detects known merchant, date, and total amount", () => {
  const sampleTicket = `
    SUPERMERCADOS DIA %
    Av. Rivadavia 1234, CABA
    CUIT: 30-12345678-9
    Fecha: 15/10/2026 Hora: 18:30:22
    Ticket Factura B
    --------------------------------
    PAN LACTAL               $ 850.00
    LECHE ENTERA             $ 920.50
    QUESO CREMOSO           $ 2450.00
    --------------------------------
    SUBTOTAL                $ 4220.50
    TOTAL A PAGAR           $ 4.220,50
    TARJETA DE DEBITO
    Muchas gracias por su compra
  `;

  const result = parseReceiptText(sampleTicket, CATS);

  assert.ok(result.desc.toLowerCase().includes("día") || result.desc.toLowerCase().includes("dia"));
  assert.equal(result.cat, "Comida");
  assert.equal(result.amount, 4220.5);
  assert.equal(result.date, "2026-10-15");
  assert.equal(result.confidence, "high");
});

test("parseReceiptText handles alternative date formats and transport merchant", () => {
  const sampleUber = `
    Comprobante de viaje - Uber Technologies Inc
    Fecha del viaje: 2026-11-05
    Tu tarifa total: € 18.75
    Método de pago: Visa terminada en 4321
    Esperamos verte pronto.
  `;

  const result = parseReceiptText(sampleUber, CATS);

  assert.equal(result.desc, "Uber");
  assert.equal(result.cat, "Transporte");
  assert.equal(result.amount, 18.75);
  assert.equal(result.date, "2026-11-05");
  assert.equal(result.confidence, "high");
});

test("parseReceiptText extracts textual dates in Spanish", () => {
  const sampleTextualDate = `
    FARMACITY S.A.
    Buenos Aires, 12 de marzo de 2026
    Ticket Consumidor Final
    Medicamentos varios
    IMPORTE TOTAL: $ 8.500,00
  `;

  const result = parseReceiptText(sampleTextualDate, CATS);

  assert.equal(result.desc, "Farmacity");
  assert.equal(result.cat, "Salud");
  assert.equal(result.amount, 8500);
  assert.equal(result.date, "2026-03-12");
});

test("sanitizeCsvCell in parser module behaves consistently with CSV standards", () => {
  assert.equal(sanitizeCsvCell("=1+1"), "\"'=1+1\"");
  assert.equal(sanitizeCsvCell("@SUM(A1:A5)"), "\"'@SUM(A1:A5)\"");
  assert.equal(sanitizeCsvCell("-50.25", true), "-50.25");
  assert.equal(sanitizeCsvCell("Comercio \"El Faro\""), '"Comercio ""El Faro"""');
});

test("parseReceiptText resolves v3 category objects and falls back safely", () => {
  const sampleUber = `
    Uber Technologies Inc
    Fecha: 2026-11-05
    Total: $ 25.00
  `;

  // Con categorías v3 completas resuelve al ID "transporte"
  const resDefault = parseReceiptText(sampleUber, DEFAULT_CATEGORIES);
  assert.equal(resDefault.cat, "transporte");

  // Si el usuario eliminó "Transporte", hace fallback seguro a "otros"
  const withoutTransport = DEFAULT_CATEGORIES.filter((c) => c.id !== "transporte");
  const resFallbackOtros = parseReceiptText(sampleUber, withoutTransport);
  assert.equal(resFallbackOtros.cat, "otros");

  // Si tampoco existe "otros", usa la primera categoría disponible
  const customOnly = [{ id: "mascotas", name: "Mascotas", icon: "🐾", color: "#f97316", budget: 0 }];
  const resFirst = parseReceiptText(sampleUber, customOnly);
  assert.equal(resFirst.cat, "mascotas");
});
