/**
 * ============================================================================
 * Spendly - Módulo Lector Inteligente de Comprobantes (PDF e Imágenes)
 * ES Module — ported from js/scanner.js
 * ============================================================================
 */

"use strict";

import { State, uid, today, formatCurrency } from "../core/state.js";
import { parseReceiptText } from "./parser.js";

const $ = (id) => document.getElementById(id);

// Versiones fijadas exactas (carga bajo demanda con soporte offline)
export const TESSERACT_CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
export const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
export const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

let currentParsedData = null;
let currentFilePreview = null;

/**
 * Carga dinámica segura de scripts con verificación offline previa
 */
async function loadScriptWithOfflineCheck(src) {
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) {
    if (existing.dataset.loaded) return;
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", resolve);
      existing.addEventListener("error", reject);
    });
  }

  // Si estamos sin conexión, verificar si el archivo está en cachés disponibles
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    let cached = false;
    if ("caches" in window) {
      try {
        const match = await caches.match(src);
        if (match) cached = true;
      } catch (e) {
        // Ignorar error al consultar caches
      }
    }
    if (!cached) {
      throw new Error(
        "No hay conexión a internet y el motor OCR no está en caché. Conéctate a internet para el primer uso."
      );
    }
  }

  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.crossOrigin = "anonymous";
    s.onload = () => {
      s.dataset.loaded = "true";
      resolve();
    };
    s.onerror = () => {
      s.remove();
      reject(new Error(`No se pudo cargar la librería desde ${src}. Verifica tu conexión.`));
    };
    document.head.appendChild(s);
  });
}

/**
 * Extrae texto de un archivo PDF usando PDF.js (cargado bajo demanda)
 */
async function extractTextFromPdf(arrayBuffer, updateStatus) {
  if (!window.pdfjsLib) {
    updateStatus("Cargando lector de documentos PDF...");
    await loadScriptWithOfflineCheck(PDFJS_CDN);
  }
  if (!window.pdfjsLib) {
    throw new Error("PDF.js no está disponible tras la carga.");
  }
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;

  updateStatus("Leyendo páginas del PDF...");
  const loadingTask = window.pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  let fullText = "";
  const numPages = Math.min(pdf.numPages, 3);

  for (let i = 1; i <= numPages; i++) {
    updateStatus(`Extrayendo texto de página ${i} de ${pdf.numPages}...`);
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageStr = textContent.items.map((item) => item.str).join(" ");
    fullText += pageStr + "\n";
  }

  // Si el PDF contiene poco texto (PDF escaneado), renderizar primera página a canvas y aplicar OCR
  if (fullText.trim().length < 25 && pdf.numPages > 0) {
    updateStatus("PDF escaneado detectado. Iniciando OCR óptico...");
    const page1 = await pdf.getPage(1);
    const viewport = page1.getViewport({ scale: 2.0 });
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page1.render({ canvasContext: ctx, viewport }).promise;
    return await extractTextFromImage(canvas, updateStatus);
  }

  return fullText;
}

/**
 * Extrae texto de una imagen usando Tesseract.js (con cierre garantizado del worker en finally)
 */
async function extractTextFromImage(imageSource, updateStatus) {
  updateStatus("Cargando motor de reconocimiento óptico (OCR)...");
  if (!window.Tesseract) {
    await loadScriptWithOfflineCheck(TESSERACT_CDN);
  }

  updateStatus("Iniciando motor de OCR en español...");
  let worker = null;
  try {
    worker = await window.Tesseract.createWorker("spa", 1, {
      logger: (m) => {
        if (m.status === "recognizing text" && m.progress) {
          const pct = Math.round(m.progress * 100);
          updateStatus(`Reconociendo texto: ${pct}%...`);
        }
      }
    });

    const ret = await worker.recognize(imageSource);
    return ret.data.text;
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch (termErr) {
        console.warn("Error terminando worker OCR:", termErr);
      }
    }
  }
}

// ----------------------------------------------------------------------------
// Manejo del Modal de Revisión
// ----------------------------------------------------------------------------

function openScannerModal() {
  const modal = $("receipt-modal");
  const loading = $("receipt-loading");
  const form = $("receipt-review-form");

  if (modal) modal.removeAttribute("hidden");
  if (loading) loading.removeAttribute("hidden");
  if (form) form.setAttribute("hidden", "true");
}

function closeScannerModal() {
  const modal = $("receipt-modal");
  const fileInput = $("receipt-file-input");

  if (modal) modal.setAttribute("hidden", "true");
  if (fileInput) fileInput.value = "";
  currentParsedData = null;
  currentFilePreview = null;
}

function updateLoadingStatus(text) {
  const el = $("receipt-loading-text");
  if (el) el.textContent = text;
}

function showReviewForm(parsed, file) {
  const loading = $("receipt-loading");
  const form = $("receipt-review-form");

  if (loading) loading.setAttribute("hidden", "true");
  if (form) form.removeAttribute("hidden");

  const nameEl = $("receipt-file-name");
  if (nameEl) nameEl.textContent = file.name;

  const thumbEl = $("receipt-preview-thumb");
  if (thumbEl) {
    if (currentFilePreview) {
      thumbEl.textContent = "";
      const img = document.createElement("img");
      img.src = currentFilePreview;
      img.alt = "Vista previa";
      img.style.width = "100%";
      img.style.height = "100%";
      img.style.objectFit = "cover";
      img.style.borderRadius = "8px";
      thumbEl.appendChild(img);
    } else {
      thumbEl.textContent = file.type === "application/pdf" ? "📄" : "🖼️";
    }
  }

  // Rellenar campos del formulario
  const descInput = $("receipt-desc");
  const amtInput = $("receipt-amt");
  const dateInput = $("receipt-date");
  const catSelect = $("receipt-cat");
  const rawTextEl = $("receipt-raw-text");

  if (descInput) descInput.value = parsed.desc || "";
  if (amtInput) amtInput.value = parsed.amount !== null ? String(parsed.amount).replace(".", ",") : "";
  if (dateInput) dateInput.value = parsed.date || today();

  if (catSelect) {
    catSelect.replaceChildren();
    const categories = State.categories || [];
    categories.forEach((cat) => {
      const opt = new Option(`${cat.icon} ${cat.name}`, cat.id);
      catSelect.appendChild(opt);
    });
    const matched = categories.find(
      (c) => c.id === parsed.cat || c.name.toLowerCase() === String(parsed.cat || "").toLowerCase()
    );
    catSelect.value = matched ? matched.id : (categories[0] ? categories[0].id : "otros");
  }

  if (rawTextEl) {
    rawTextEl.textContent = parsed.rawText || "(No se detectó texto)";
  }

  const recCheck = $("receipt-rec");
  if (recCheck) recCheck.checked = false;

  currentParsedData = parsed;
  if (amtInput) amtInput.focus();
}

/**
 * Inicializa el módulo de escaneo y conecta los eventos del DOM
 * @param {object} options
 * @param {Function} options.onAddExpense - callback({ id, desc, amount, cat, date, isRecurring })
 * @param {Function} options.showToast
 */
export function initScanner({ onAddExpense, showToast }) {
  const scanBtn = $("btn-scan-receipt");
  const scanBtnHeader = $("btn-scan-receipt-hero");
  const fileInput = $("receipt-file-input");
  const btnCancel = $("btn-cancel-receipt");
  const btnClose = $("btn-close-receipt-modal");
  const btnConfirm = $("btn-confirm-receipt");
  const dropzone = $("receipt-dropzone");

  const triggerUpload = () => {
    if (fileInput) fileInput.click();
  };

  if (scanBtn) scanBtn.onclick = triggerUpload;
  if (scanBtnHeader) scanBtnHeader.onclick = triggerUpload;

  async function handleFileSelected(file) {
    if (!file) return;

    openScannerModal();
    updateLoadingStatus("Cargando archivo...");

    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (e) => {
        currentFilePreview = e.target.result;
      };
      reader.readAsDataURL(file);
    }

    try {
      let rawText = "";

      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        const buffer = await file.arrayBuffer();
        rawText = await extractTextFromPdf(buffer, updateLoadingStatus);
      } else if (file.type.startsWith("image/")) {
        rawText = await extractTextFromImage(file, updateLoadingStatus);
      } else {
        throw new Error("Formato no compatible. Por favor sube una imagen (PNG, JPG) o un PDF.");
      }

      updateLoadingStatus("Identificando datos y montos...");
      const parsed = parseReceiptText(rawText, State.categories);
      parsed.rawText = rawText;
      showReviewForm(parsed, file);
    } catch (err) {
      console.error("Error al procesar comprobante:", err);
      const loading = $("receipt-loading");
      if (loading) loading.setAttribute("hidden", "true");
      alert(
        "No se pudo leer el comprobante automáticamente: " +
          (err.message || "Error al procesar") +
          ". Puedes registrar el gasto manualmente."
      );
      closeScannerModal();
    }
  }

  if (fileInput) {
    fileInput.onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleFileSelected(file);
    };
  }

  // Drag & Drop
  if (dropzone) {
    dropzone.onclick = triggerUpload;
    dropzone.ondragover = (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    };
    dropzone.ondragleave = () => {
      dropzone.classList.remove("dragover");
    };
    dropzone.ondrop = (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFileSelected(file);
    };
  }

  function handleSaveReceiptExpense() {
    const desc = ($("receipt-desc")?.value || "").trim();
    const amtStr = ($("receipt-amt")?.value || "").replace(",", ".");
    const amountVal = parseFloat(amtStr);
    const dateVal = $("receipt-date")?.value || today();
    const catVal = $("receipt-cat")?.value || State.categories[0]?.id || "otros";
    const isRecurring = !!$("receipt-rec")?.checked;

    if (!desc || isNaN(amountVal) || amountVal <= 0 || !dateVal) {
      alert("Por favor verifica que la descripción, importe mayor a 0 y fecha sean válidos.");
      return;
    }

    const expense = {
      id: uid(),
      desc,
      amount: Math.round(amountVal * 100) / 100,
      cat: catVal,
      date: dateVal,
      isRecurring
    };

    closeScannerModal();

    if (onAddExpense) {
      onAddExpense(expense);
    }
  }

  if (btnCancel) btnCancel.onclick = closeScannerModal;
  if (btnClose) btnClose.onclick = closeScannerModal;
  if (btnConfirm) btnConfirm.onclick = handleSaveReceiptExpense;

  const receiptModal = $("receipt-modal");
  if (receiptModal) {
    receiptModal.addEventListener("click", (e) => {
      if (e.target === receiptModal) closeScannerModal();
    });
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const modal = $("receipt-modal");
      if (modal && !modal.hasAttribute("hidden")) {
        closeScannerModal();
      }
    }
  });
}
