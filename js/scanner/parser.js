/**
 * ============================================================================
 * Spendly - Parser Heurístico de Comprobantes (Pure Functions, ES Module)
 * No DOM, no CDN, no side effects — compatible with Node.js for testing.
 * ============================================================================
 */

// ---------------------------------------------------------------------------
// Tabla de comercios conocidos (name → category name)
// ---------------------------------------------------------------------------
const KNOWN_MERCHANTS = [
  { name: "Carrefour", pattern: /\bcarrefour\b/i, cat: "Comida" },
  { name: "Coto", pattern: /\bcoto\b/i, cat: "Comida" },
  { name: "Supermercado Día", pattern: /\b(dia%|supermercados? dia|dia argentina|distribuidora internacional)\b/i, cat: "Comida" },
  { name: "Mercadona", pattern: /\bmercadona\b/i, cat: "Comida" },
  { name: "Jumbo", pattern: /\bjumbo\b/i, cat: "Comida" },
  { name: "Disco", pattern: /\bdisco\b/i, cat: "Comida" },
  { name: "Vea", pattern: /\bsupermercados? vea\b/i, cat: "Comida" },
  { name: "ChangoMás", pattern: /\b(changomas|chango mas|walmart)\b/i, cat: "Comida" },
  { name: "Lider", pattern: /\blider\b/i, cat: "Comida" },
  { name: "Lidl", pattern: /\blidl\b/i, cat: "Comida" },
  { name: "Eroski", pattern: /\beroski\b/i, cat: "Comida" },
  { name: "McDonald's", pattern: /\b(mcdonald|mc donald)\b/i, cat: "Comida" },
  { name: "Burger King", pattern: /\bburger king\b/i, cat: "Comida" },
  { name: "Starbucks", pattern: /\bstarbucks\b/i, cat: "Comida" },
  { name: "Mostaza", pattern: /\bmostaza\b/i, cat: "Comida" },
  { name: "Subway", pattern: /\bsubway\b/i, cat: "Comida" },
  { name: "KFC", pattern: /\bkfc\b/i, cat: "Comida" },
  { name: "PedidosYa", pattern: /\bpedidosya\b/i, cat: "Comida" },
  { name: "Rappi", pattern: /\brappi\b/i, cat: "Comida" },
  { name: "Uber Eats", pattern: /\buber eats\b/i, cat: "Comida" },
  { name: "YPF", pattern: /\bypf\b/i, cat: "Transporte" },
  { name: "Shell", pattern: /\bshell\b/i, cat: "Transporte" },
  { name: "Axion Energy", pattern: /\baxion\b/i, cat: "Transporte" },
  { name: "Repsol", pattern: /\brepsol\b/i, cat: "Transporte" },
  { name: "Puma Energy", pattern: /\bpuma energy\b/i, cat: "Transporte" },
  { name: "Uber", pattern: /\buber\b/i, cat: "Transporte" },
  { name: "Cabify", pattern: /\bcabify\b/i, cat: "Transporte" },
  { name: "Beat", pattern: /\bbeat\b/i, cat: "Transporte" },
  { name: "DiDi", pattern: /\bdidi\b/i, cat: "Transporte" },
  { name: "SUBE", pattern: /\bsube\b/i, cat: "Transporte" },
  { name: "Farmacity", pattern: /\bfarmacity\b/i, cat: "Salud" },
  { name: "Farmacia", pattern: /\bfarmacia\b/i, cat: "Salud" },
  { name: "Doctor Ahorro", pattern: /\bdr\.? ahorro\b/i, cat: "Salud" },
  { name: "Netflix", pattern: /\bnetflix\b/i, cat: "Suscripciones" },
  { name: "Spotify", pattern: /\bspotify\b/i, cat: "Suscripciones" },
  { name: "YouTube Premium", pattern: /\byoutube\b/i, cat: "Suscripciones" },
  { name: "Disney+", pattern: /\bdisney\b/i, cat: "Suscripciones" },
  { name: "HBO", pattern: /\bhbo\b/i, cat: "Suscripciones" },
  { name: "Amazon Prime", pattern: /\b(amazon prime|prime video)\b/i, cat: "Suscripciones" },
  { name: "Apple", pattern: /\b(apple|itunes|icloud)\b/i, cat: "Suscripciones" },
  { name: "Google Storage", pattern: /\bgoogle\b/i, cat: "Suscripciones" },
  { name: "OpenAI", pattern: /\bopenai\b/i, cat: "Suscripciones" },
  { name: "Edenor", pattern: /\bedenor\b/i, cat: "Vivienda" },
  { name: "Edesur", pattern: /\bedesur\b/i, cat: "Vivienda" },
  { name: "Metrogas", pattern: /\bmetrogas\b/i, cat: "Vivienda" },
  { name: "Naturgy", pattern: /\bnaturgy\b/i, cat: "Vivienda" },
  { name: "AySA", pattern: /\baysa\b/i, cat: "Vivienda" },
  { name: "Mercado Libre", pattern: /\bmercado libre\b/i, cat: "Compras" },
  { name: "Mercado Pago", pattern: /\bmercado pago\b/i, cat: "Compras" },
  { name: "Amazon", pattern: /\bamazon\b/i, cat: "Compras" },
  { name: "Zara", pattern: /\bzara\b/i, cat: "Compras" },
  { name: "H&M", pattern: /\bh&m\b/i, cat: "Compras" },
  { name: "Falabella", pattern: /\bfalabella\b/i, cat: "Compras" },
  { name: "Bershka", pattern: /\bbershka\b/i, cat: "Compras" },
  { name: "Pull&Bear", pattern: /\bpull\b/i, cat: "Compras" },
  { name: "Adidas", pattern: /\badidas\b/i, cat: "Compras" },
  { name: "Nike", pattern: /\bnike\b/i, cat: "Compras" },
];

// ---------------------------------------------------------------------------
// Palabras de ruido (filtrar de heurística de descripción)
// ---------------------------------------------------------------------------
const NOISE_WORDS = [
  "factura", "ticket", "comprobante", "original", "duplicado", "cuit", "c.u.i.t",
  "fecha", "hora", "caja", "cajero", "pv", "punto de venta", "i.v.a", "iva",
  "responsable inscripto", "consumidor final", "monotributo", "ingresos brutos",
  "ing. brutos", "domicilio", "sucursal", "tel", "telefono", "tarjeta", "terminal",
  "pagina", "orden", "transaccion", "autorizacion", "afip", "dgi", "ticket fiscal"
];

// ---------------------------------------------------------------------------
// Meses en español para detección de fechas textuales
// ---------------------------------------------------------------------------
const MONTH_NAMES = {
  enero: "01", ene: "01",
  febrero: "02", feb: "02",
  marzo: "03", mar: "03",
  abril: "04", abr: "04",
  mayo: "05",
  junio: "06", jun: "06",
  julio: "07", jul: "07",
  agosto: "08", ago: "08",
  septiembre: "09", sep: "09", sept: "09",
  octubre: "10", oct: "10",
  noviembre: "11", nov: "11",
  diciembre: "12", dic: "12",
};

// ---------------------------------------------------------------------------
// Helpers internos
// ---------------------------------------------------------------------------

/**
 * Normalize a numeric string with European or Anglo-Saxon formatting to a float.
 * @param {string} str
 * @returns {number}
 */
function normalizeNumber(str) {
  if (!str) return 0;
  str = str.replace(/[\s]/g, "");
  if (str.includes(".") && str.includes(",")) {
    if (str.lastIndexOf(",") > str.lastIndexOf(".")) {
      // European: 1.250,50
      str = str.replace(/\./g, "").replace(",", ".");
    } else {
      // Anglo-Saxon: 1,250.50
      str = str.replace(/,/g, "");
    }
  } else if (str.includes(",")) {
    // Only comma: could be decimal (1250,50) or thousands (1,250) — treat as decimal
    str = str.replace(",", ".");
  }
  const val = parseFloat(str);
  return isNaN(val) ? 0 : Math.round(val * 100) / 100;
}

/**
 * Return today as YYYY-MM-DD (browser-safe, no timezone offset issues).
 */
function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Resolve a category from categories array (either array of objects or array of tuples).
 * @param {string} catName
 * @param {Array}  categories
 * @returns {string}
 */
function resolveCat(catName, categories) {
  if (!categories || !Array.isArray(categories) || categories.length === 0) {
    return catName;
  }
  const normHint = String(catName || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  // 1. Array de objetos { id, name, ... } (v3)
  if (typeof categories[0] === "object" && !Array.isArray(categories[0])) {
    const matched = categories.find(
      (c) =>
        c.id.toLowerCase() === normHint ||
        c.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") === normHint ||
        c.name.toLowerCase().includes(normHint) ||
        normHint.includes(c.name.toLowerCase())
    );
    if (matched) return matched.id;

    const fallback = categories.find((c) => c.id === "otros") || categories[0];
    return fallback ? fallback.id : "otros";
  }

  // 2. Array de tuplas [name, color, icon] (compatibilidad con CATS)
  const matchedTuple = categories.find(
    ([name]) =>
      name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") === normHint
  );
  if (matchedTuple) return matchedTuple[0];

  const fallbackTuple = categories.find(
    ([name]) => name.toLowerCase() === "otros"
  ) || categories[0];
  return fallbackTuple ? fallbackTuple[0] : catName;
}

// ---------------------------------------------------------------------------
// Exported functions
// ---------------------------------------------------------------------------

/**
 * Parse raw OCR text from a receipt and extract structured data.
 *
 * @param {string} rawText   — raw OCR / PDF-extracted text
 * @param {Array}  CATS      — [[name, color, icon], ...] category definitions
 * @returns {{ desc:string, amount:number|null, date:string|null, cat:string, confidence:'high'|'medium'|'low' }}
 */
export function parseReceiptText(rawText, CATS) {
  if (!rawText || !rawText.trim()) {
    return {
      desc: "Comprobante",
      amount: null,
      date: todayISO(),
      cat: resolveCat("Otros", CATS),
      confidence: "low"
    };
  }

  const cleanLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const fullNormalized = rawText.toLowerCase();

  // ---- 1. Merchant / Description detection --------------------------------

  let detectedDesc = "";
  let detectedCat = "";

  // Try known merchant patterns first
  for (const item of KNOWN_MERCHANTS) {
    if (item.pattern.test(fullNormalized)) {
      detectedDesc = item.name;
      detectedCat = item.cat;
      break;
    }
  }

  // Look for explicit label lines: COMERCIO, RAZÓN SOCIAL, NOMBRE COMERCIO
  if (!detectedDesc) {
    const labelPatterns = [
      /^(?:comercio|raz[oó]n social|nombre comercio)[:\s]+(.+)/i,
    ];
    for (const line of cleanLines) {
      for (const pat of labelPatterns) {
        const m = line.match(pat);
        if (m && m[1].trim().length > 1) {
          detectedDesc = m[1].trim().slice(0, 60);
          break;
        }
      }
      if (detectedDesc) break;
    }
  }

  // Heuristic: scan first 6 non-noise lines for a meaningful text
  if (!detectedDesc) {
    for (let i = 0; i < Math.min(cleanLines.length, 6); i++) {
      const line = cleanLines[i];
      const lower = line.toLowerCase();
      const hasNoise = NOISE_WORDS.some((w) => lower.includes(w));
      const hasLetters = /[a-zA-ZáéíóúÁÉÍÓÚñÑ]{3,}/.test(line);
      if (!hasNoise && hasLetters && line.length < 50) {
        detectedDesc = line.replace(/[^\w\s\.\-áéíóúÁÉÍÓÚñÑ]/g, "").trim();
        break;
      }
    }
  }

  if (!detectedDesc) {
    detectedDesc = cleanLines[0] ? cleanLines[0].slice(0, 40) : "Gasto con comprobante";
  }

  // ---- 2. Category by keyword matching ------------------------------------

  if (!detectedCat) {
    if (/\b(super|mercado|carrefour|walmart|dia|lider|jumbo|coto|restaurante?|rest\.|pizza|burger|cafe|kfc|mcdonald|comida|almacen|panaderia|cena|almuerzo|vianda|kiosco)\b/i.test(fullNormalized)) {
      detectedCat = "Comida";
    } else if (/\b(uber|taxi|metro|subte|bus|colectivo|tren|cabify|beat|didi|remis|estacion|nafta|shell|ypf|combustible|gnc|peaje|estacionamiento|pasaje)\b/i.test(fullNormalized)) {
      detectedCat = "Transporte";
    } else if (/\b(farmacia|drogueria|medico|clinica|hospital|laboratorio|optica|medicamento|remedio|consulta)\b/i.test(fullNormalized)) {
      detectedCat = "Salud";
    } else if (/\b(amazon|mercado libre|falabella|zara|h&m|tienda|bershka|pull|adidas|nike|ropa|calzado|indumentaria|shopping)\b/i.test(fullNormalized)) {
      detectedCat = "Compras";
    } else if (/\b(netflix|spotify|disney|hbo|amazon prime|apple|youtube|icloud|openai)\b/i.test(fullNormalized)) {
      detectedCat = "Suscripciones";
    } else if (/\b(alquiler|expensas|luz|gas|agua|edesur|edenor|metrogas|aguas|electricidad|internet|servicio)\b/i.test(fullNormalized)) {
      detectedCat = "Vivienda";
    } else if (/\b(cine|teatro|parque|bar|boliche|discoteca|recital|show|salida|juego)\b/i.test(fullNormalized)) {
      detectedCat = "Ocio";
    }
  }

  if (!detectedCat) detectedCat = "Otros";
  detectedCat = resolveCat(detectedCat, CATS);

  // ---- 3. Amount detection ------------------------------------------------

  let detectedAmount = null;
  const amountCandidates = [];
  const totalRegex = /\b(total|importe|pagar|pagado|neto|monto|cobrado|total\s*\$|total\s*eur)\b/i;

  cleanLines.forEach((line) => {
    const isTotalLine = totalRegex.test(line) && !/\bsubtotal\b/i.test(line);
    const matches = line.match(/(?:[\$€£]\s*)?([0-9]{1,3}(?:[.,][0-9]{3})*[.,][0-9]{2}|[0-9]+[.,][0-9]{2}|[0-9]{2,})/g);

    if (matches) {
      matches.forEach((m) => {
        const cleanNumStr = m.replace(/[\$€£\s]/g, "");
        const num = normalizeNumber(cleanNumStr);
        if (num > 0 && num < 10_000_000) {
          amountCandidates.push({ val: num, isTotalLine, line });
        }
      });
    }
  });

  const totalMatches = amountCandidates.filter((c) => c.isTotalLine);
  if (totalMatches.length > 0) {
    detectedAmount = Math.max(...totalMatches.map((c) => c.val));
  } else if (amountCandidates.length > 0) {
    const lastHalf = amountCandidates.slice(Math.floor(amountCandidates.length / 2));
    const pool = lastHalf.length > 0 ? lastHalf : amountCandidates;
    detectedAmount = Math.max(...pool.map((c) => c.val));
  }

  // ---- 4. Date detection --------------------------------------------------

  let detectedDate = null;

  // Pattern 1: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (or 2-digit year)
  const dmyMatch = rawText.match(/\b(0?[1-9]|[12][0-9]|3[01])[\/\-\.](0?[1-9]|1[0-2])[\/\-\.](20\d{2}|\d{2})\b/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    let year = dmyMatch[3];
    if (year.length === 2) year = "20" + year;
    detectedDate = `${year}-${month}-${day}`;
  }

  // Pattern 2: YYYY-MM-DD or YYYY/MM/DD
  if (!detectedDate) {
    const ymdMatch = rawText.match(/\b(20\d{2})[\/\-\.](0?[1-9]|1[0-2])[\/\-\.](0?[1-9]|[12][0-9]|3[01])\b/);
    if (ymdMatch) {
      const year = ymdMatch[1];
      const month = ymdMatch[2].padStart(2, "0");
      const day = ymdMatch[3].padStart(2, "0");
      detectedDate = `${year}-${month}-${day}`;
    }
  }

  // Pattern 3: "15 de enero de 2024" or "15 de enero 2024"
  if (!detectedDate) {
    const textDateMatch = rawText.match(
      /\b(0?[1-9]|[12][0-9]|3[01])\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+(?:de\s+)?(20\d{2}|\d{2})\b/i
    );
    if (textDateMatch) {
      const day = textDateMatch[1].padStart(2, "0");
      const monthStr = textDateMatch[2].toLowerCase();
      const month = MONTH_NAMES[monthStr] || "01";
      let year = textDateMatch[3];
      if (year.length === 2) year = "20" + year;
      detectedDate = `${year}-${month}-${day}`;
    }
  }

  // Pattern 4: "15 ENE 2024" (abbreviated month, case-insensitive)
  if (!detectedDate) {
    const abbrevMatch = rawText.match(
      /\b(0?[1-9]|[12][0-9]|3[01])\s+(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|SEPT|OCT|NOV|DIC)\s+(20\d{2}|\d{2})\b/i
    );
    if (abbrevMatch) {
      const day = abbrevMatch[1].padStart(2, "0");
      const monthStr = abbrevMatch[2].toLowerCase();
      const month = MONTH_NAMES[monthStr] || "01";
      let year = abbrevMatch[3];
      if (year.length === 2) year = "20" + year;
      detectedDate = `${year}-${month}-${day}`;
    }
  }

  // ---- 5. Confidence scoring ----------------------------------------------

  const hasDesc = !!detectedDesc && detectedDesc !== "Comprobante";
  const hasAmount = detectedAmount !== null && detectedAmount > 0;
  const hasDate = detectedDate !== null;

  const found = [hasDesc, hasAmount, hasDate].filter(Boolean).length;
  const confidence = found === 3 ? "high" : found >= 2 ? "medium" : "low";

  return {
    desc: detectedDesc,
    amount: hasAmount ? detectedAmount : null,
    date: detectedDate,
    cat: detectedCat,
    confidence
  };
}

/**
 * Sanitize a value for safe inclusion in a CSV cell.
 * Prevents CSV formula injection, escapes quotes, and wraps in double quotes.
 *
 * @param {*}       value
 * @param {boolean} isNumeric  — if true, skip injection-prefix check
 * @returns {string}
 */
export function sanitizeCsvCell(value, isNumeric = false) {
  if (isNumeric) {
    return String(value == null ? "" : value);
  }
  let str = String(value == null ? "" : value);

  // Escape double quotes by doubling
  str = str.replace(/"/g, '""');

  // Prevent formula injection for text cells
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }

  // Wrap in double quotes
  return `"${str}"`;
}
