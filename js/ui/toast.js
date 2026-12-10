/**
 * Sistema de Notificaciones Toast
 */

function createElement(tag, className, textContent) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (textContent !== undefined && textContent !== null) el.textContent = textContent;
  return el;
}

/**
 * Muestra una notificación toast en pantalla.
 * @param {string} message - Mensaje a mostrar
 * @param {'info'|'success'|'error'} type - Tipo de toast
 * @param {string} icon - Emoji/icono
 */
export function showToast(message, type = 'info', icon = '✨') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = createElement('div', `toast toast-${type}`);
  const iconSpan = createElement('span', null, icon);
  const textSpan = createElement('span', null, message);

  toast.appendChild(iconSpan);
  toast.appendChild(textSpan);
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px) scale(0.95)';
    setTimeout(() => toast.remove(), 250);
  }, 3200);
}
