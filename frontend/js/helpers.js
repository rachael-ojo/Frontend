/**
 * helpers.js — Shared utility functions
 */

/* ── Navigation ─────────────────────────────────── */
export function navigate(path) { window.location.href = path; }

export function getQueryParam(key) {
  return new URLSearchParams(window.location.search).get(key);
}

/* ── Toast ──────────────────────────────────────── */
let _toastContainer = null;
function getToastContainer() {
  if (!_toastContainer) {
    _toastContainer = document.createElement('div');
    _toastContainer.id = 'toast-container';
    document.body.appendChild(_toastContainer);
  }
  return _toastContainer;
}

const TOAST_ICONS = {
  success: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`,
  error:   `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
  warning: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  info:    `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
};

export function showToast(message, type = 'info', duration = 3500) {
  const container = getToastContainer();
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `${TOAST_ICONS[type] || ''}<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  const remove = () => {
    toast.classList.add('hiding');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
    setTimeout(() => toast.remove(), 300);
  };

  const timer = setTimeout(remove, duration);
  toast.addEventListener('click', () => { clearTimeout(timer); remove(); });
}

/* ── Avatar ─────────────────────────────────────── */
const AVATAR_COLORS = [
  'avatar-color-0','avatar-color-1','avatar-color-2','avatar-color-3',
  'avatar-color-4','avatar-color-5','avatar-color-6','avatar-color-7',
  'avatar-color-8','avatar-color-9',
];

export function getAvatarColor(id) {
  const hash = String(id || '').split('').reduce((a,c) => a + c.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getInitials(firstName = '', lastName = '') {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

/**
 * Render an avatar element.
 * @param {object} user - { id, firstName, lastName, avatarUrl }
 * @param {string} size - 'xs'|'sm'|''|'md'|'lg'|'xl'|'2xl'
 */
export function renderAvatar(user, size = '') {
  const sizeClass = size ? `avatar-${size}` : 'avatar';
  if (user?.avatarUrl) {
    return `<div class="${sizeClass} avatar" title="${escapeHtml(user.firstName+' '+user.lastName)}"><img src="${escapeHtml(user.avatarUrl)}" alt="${escapeHtml(user.firstName)}"></div>`;
  }
  const color    = getAvatarColor(user?.id);
  const initials = getInitials(user?.firstName, user?.lastName);
  return `<div class="${sizeClass} avatar ${color}" title="${escapeHtml((user?.firstName||'')+' '+(user?.lastName||''))}"><span class="avatar-initials">${escapeHtml(initials)}</span></div>`;
}

/* ── Date / time ─────────────────────────────────── */
const LOCALE = navigator.language || 'en-US';

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(LOCALE, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60)   return 'just now';
  if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff/86400)}d ago`;
  return formatDate(iso);
}

export function isDueSoon(iso) {
  if (!iso) return false;
  const diff = (new Date(iso).getTime() - Date.now()) / 1000 / 3600;
  return diff >= 0 && diff <= 24;
}

export function isOverdue(iso) {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

/* ── HTML ────────────────────────────────────────── */
export function escapeHtml(str) {
  if (!str && str !== 0) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function nl2br(str) {
  return escapeHtml(str).replace(/\n/g, '<br>');
}

/* ── DOM ─────────────────────────────────────────── */
export function qs(selector, parent = document) { return parent.querySelector(selector); }
export function qsa(selector, parent = document) { return [...parent.querySelectorAll(selector)]; }

export function el(tag, attrs = {}, ...children) {
  const elem = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs)) {
    if (k === 'class') elem.className = v;
    else if (k === 'html') elem.innerHTML = v;
    else elem.setAttribute(k, v);
  }
  children.forEach(c => typeof c === 'string' ? elem.append(c) : c && elem.appendChild(c));
  return elem;
}

export function setHTML(selector, html, parent = document) {
  const elem = parent.querySelector(selector);
  if (elem) elem.innerHTML = html;
}

export function show(el) { el?.classList.remove('hidden'); }
export function hide(el) { el?.classList.add('hidden'); }
export function toggle(el, force) { el?.classList.toggle('hidden', force !== undefined ? !force : undefined); }

/* ── Modal ───────────────────────────────────────── */
export function openModal(id) {
  const m = document.getElementById(id);
  m?.classList.remove('hidden');
}
export function closeModal(id) {
  const m = document.getElementById(id);
  m?.classList.add('hidden');
}
export function initModalClose(overlayId, modalId) {
  const overlay = document.getElementById(overlayId);
  overlay?.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal(overlayId);
  });
  document.querySelectorAll(`[data-close="${overlayId}"]`).forEach(btn => {
    btn.addEventListener('click', () => closeModal(overlayId));
  });
}

/* ── Dropdown ────────────────────────────────────── */
export function initDropdown(triggerId, menuId) {
  const trigger = document.getElementById(triggerId);
  const menu    = document.getElementById(menuId);
  if (!trigger || !menu) return;

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !menu.classList.contains('hidden');
    closeAllDropdowns();
    if (!isOpen) {
      menu.classList.remove('hidden');
      trigger.classList.add('open');
    }
  });
}

export function closeAllDropdowns() {
  document.querySelectorAll('.dropdown-menu').forEach(m => m.classList.add('hidden'));
  document.querySelectorAll('.user-menu-trigger').forEach(t => t.classList.remove('open'));
}

document.addEventListener('click', closeAllDropdowns);

/* ── Debounce ────────────────────────────────────── */
export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
}

/* ── Priority ────────────────────────────────────── */
export const PRIORITY_COLORS = { high: '#EF4444', medium: '#F59E0B', low: '#10B981' };
export const PRIORITY_LABELS = { high: 'High', medium: 'Medium', low: 'Low' };

export function priorityDot(priority) {
  const color = PRIORITY_COLORS[priority] || '#94A3B8';
  return `<span style="width:8px;height:8px;border-radius:50%;background:${color};display:inline-block;flex-shrink:0;"></span>`;
}

/* ── Storage helper ──────────────────────────────── */
export function lsGet(key, fallback = null) {
  try { const v = localStorage.getItem(key); return v !== null ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
export function lsSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

/* ── Color utilities ─────────────────────────────── */
/** Return white or dark text color for best contrast on a given bg hex */
export function contrastColor(hex) {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  const luminance = (0.299*r + 0.587*g + 0.114*b) / 255;
  return luminance > 0.5 ? '#1E293B' : '#FFFFFF';
}
