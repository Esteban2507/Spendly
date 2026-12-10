/**
 * Gestión de Temas (Claro / Oscuro / Sistema)
 */

const THEME_KEY = 'spendly-theme';

function applyTheme(theme, showToastFn) {
  const themeBtn = document.getElementById('theme-btn');
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
    if (themeBtn) themeBtn.textContent = '🌙';
  } else if (theme === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
    if (themeBtn) themeBtn.textContent = '☀️';
  } else {
    document.documentElement.removeAttribute('data-theme');
    if (themeBtn) themeBtn.textContent = '💻';
  }
}

/**
 * Inicializa el sistema de temas y conecta el botón #theme-btn.
 * @param {Function} showToastFn - Función showToast del módulo toast.js
 */
export function initTheme(showToastFn) {
  const savedTheme = localStorage.getItem(THEME_KEY) || 'auto';
  applyTheme(savedTheme, showToastFn);

  const themeBtn = document.getElementById('theme-btn');
  if (themeBtn) {
    themeBtn.onclick = () => {
      const current = document.documentElement.getAttribute('data-theme') || 'auto';
      let next = 'auto';
      if (current === 'auto') next = 'dark';
      else if (current === 'dark') next = 'light';
      else next = 'auto';

      applyTheme(next, showToastFn);
      localStorage.setItem(THEME_KEY, next);

      if (showToastFn) {
        showToastFn(
          next === 'dark' ? 'Modo oscuro activado 🌙'
            : next === 'light' ? 'Modo claro activado ☀️'
              : 'Tema del sistema 💻',
          'info'
        );
      }
    };
  }
}
