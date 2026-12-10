# Spendly

Spendly es una aplicación web progresiva e instalable (PWA) de arquitectura **zero-build** (HTML5, CSS3 y Vanilla ES6+ nativo) para gestionar tus finanzas personales y gastos mensuales: control de presupuesto, categorías visuales y coloridas, escáner de comprobantes (PDF / Imágenes con OCR), detección inteligente de gastos recurrentes, gráficos de evolución interactivos y exportación de datos segura a CSV y JSON.

No requiere servidor ni procesos de compilación (Webpack, Vite o Babel): todos tus datos se procesan y almacenan de forma 100% privada en tu propio dispositivo mediante una capa asíncrona de **IndexedDB** con migración automática y respaldo en `localStorage`.

---

## 📁 Estructura del Proyecto

El código está organizado de manera modular mediante **ES Modules nativos** con flujo de dependencias unidireccional:

```text
spendly/
├── index.html              # Estructura semántica, carga únicamente js/app.js como módulo ES
├── manifest.webmanifest    # Configuración PWA (nombre, tema #00e5bc, iconos e instalación)
├── sw.js                   # Service Worker PWA (APP_CACHE: spendly-v11, VENDOR_CACHE: spendly-vendor-v1)
├── server.mjs              # Servidor HTTP local ligero (zero-dependency) para desarrollo y pruebas
├── README.md               # Documentación y guía del proyecto
├── .github/
│   └── workflows/
│       └── test.yml        # CI automatizado con node --test en cada push/PR
├── tests/
│   ├── state.test.mjs      # Tests unitarios para parseAmount, sanitizeState y sanitización CSV
│   ├── recurring.test.mjs  # Tests para automatización y detección de recurrentes
│   └── parser.test.mjs     # Tests para parser heurístico de tickets y comprobantes
├── css/
│   └── styles.css          # Estilos modernos, paleta cromática viva, componentes y modo oscuro
├── js/
│   ├── app.js              # Orquestador principal (arranque, navegación de pestañas y mes, registro SW)
│   ├── core/
│   │   ├── state.js        # Estado central, constantes, utilidades, exportación segura CSV/JSON
│   │   ├── storage.js      # Capa asíncrona IndexedDB con fallback y migración de localStorage
│   │   ├── recurring.js    # Motor de detección y aplicación de gastos recurrentes
│   │   └── chart.js        # Motor de visualización SVG y gráfico de evolución histórica
│   ├── scanner/
│   │   ├── parser.js       # Funciones puras con heurísticas de extracción (fecha, importe, comercio)
│   │   └── scanner.js      # Integración con PDF.js y Tesseract.js (versión fijada y verificación offline)
│   ├── ui/
│   │   ├── toast.js        # Notificaciones flotantes (toast)
│   │   └── theme.js        # Gestor de temas dinámicos (Claro / Oscuro / Sistema)
│   └── views/
│       ├── summary.js      # Vista Dashboard: Hero card, desglose de categorías y evolución
│       ├── movements.js    # Vista Movimientos: Formulario, chips de categoría y lista de gastos
│       ├── recurring.js    # Vista Recurrentes: Sugerencias y administración de reglas fijas
│       └── settings.js     # Vista Ajustes: Presupuesto, divisa, copias de seguridad y cuenta
└── assets/
    ├── brand/              # Logotipo de cabecera oficial Spendly
    │   └── spendly-header-logo.png
    └── icons/              # Iconos oficiales para Android, iOS y navegadores
        ├── app-icon-512.png
        ├── icon-180.png
        ├── icon-192.png
        └── icon-512.png
```

---

## 🔒 Seguridad y Exportación CSV

- **Prevención de Inyección CSV (OWASP):** La exportación de datos en `js/core/state.js` sanitiza automáticamente celdas de texto que comiencen por `=`, `+`, `-`, `@`, `\t` o `\r` anteponiendo un apóstrofe `'`, mientras respeta números negativos en columnas numéricas.
- **Escape de comillas:** Todas las comillas dobles se duplican y las cadenas se encierran entre comillas.
- **Codificación:** Se incluye la marca de orden de bytes UTF-8 (`\uFEFF`) para compatibilidad directa con Microsoft Excel y hojas de cálculo.
- **Renderizado seguro:** No se utiliza `innerHTML` para datos controlados por el usuario, evitando vulnerabilidades XSS.

---

## ⚡ Service Worker y Modo Offline

- **`APP_CACHE` (`spendly-v11`):** Almacena todo el shell de la aplicación (HTML, CSS, módulos ES y assets).
- **`VENDOR_CACHE` (`spendly-vendor-v1`):** Caché independiente con estrategia *Cache-first* para librerías pesadas bajo demanda (PDF.js, Tesseract.js OCR, binarios WASM y datos de entrenamiento de idiomas), evitando bloqueos en la carga inicial y re-descargas en futuras actualizaciones del código fuente.
- **Navegación resiliente:** Las solicitudes de navegación SPA cuentan con fallback automático a `./index.html`.

---

## 🧪 Pruebas Unitarias

El proyecto incluye tests unitarios nativos utilizando `node:test` y `node:assert/strict` (sin dependencias npm):

```bash
node --test tests/*.test.mjs
```

Se ejecutan de manera automática en GitHub Actions ante cada push o pull request (`.github/workflows/test.yml`).

---

## 🌐 Publicación en GitHub Pages

1. Sube los cambios a tu repositorio en GitHub:
   ```bash
   git push origin main
   ```
2. En GitHub, ve a **Settings → Pages** y selecciona la rama `main` en la raíz `/ (root)`.
3. Tu aplicación estará disponible en `https://<tu-usuario>.github.io/Spendly/`.
