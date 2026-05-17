/**
 * column.js — Column management actions (rename, color, delete, reorder)
 */
import { Columns } from './api.js';
import { showToast, qs, escapeHtml } from './helpers.js';

const COLUMN_COLORS = [
  '#2563EB','#7C3AED','#059669','#D97706','#DC2626',
  '#0891B2','#64748B','#BE185D','#065F46','#92400E',
];

/* ─────────────────────────────────────────────────── */
export function initColumnActions(col, board, onUpdate) {
  const colEl   = document.querySelector(`[data-col="${col.id}"]`);
  if (!colEl) return;

  // Rename on title blur
  const titleInput = colEl.querySelector('.column-title-input');
  titleInput?.addEventListener('change', async () => {
    const newName = titleInput.value.trim();
    if (!newName || newName === col.name) return;
    try {
      await Columns.update(board.id, col.id, { name: newName });
      col.name = newName;
    } catch {
      showToast('Failed to rename column', 'error');
      titleInput.value = col.name;
    }
  });

  // Column menu
  const menuBtn = colEl.querySelector(`[data-col-menu="${col.id}"]`);
  menuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    showColumnMenu(col, board, menuBtn, onUpdate);
  });
}

/* ── Column context menu ──────────────────────────── */
function showColumnMenu(col, board, anchor, onUpdate) {
  // Remove any existing menu
  document.querySelector('.column-context-menu')?.remove();

  const menu = document.createElement('div');
  menu.className = 'dropdown-menu column-context-menu';
  menu.style.cssText = 'position:absolute;z-index:600;min-width:200px';
  menu.innerHTML = `
    <div class="dropdown-item" id="col-menu-color">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
      Change color
    </div>
    <div class="dropdown-item" id="col-menu-sort">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
      Sort cards
    </div>
    <div class="dropdown-item" id="col-menu-clear">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6l-1 14H6L5 6"/></svg>
      Clear all cards
    </div>
    <div class="dropdown-divider"></div>
    <div class="dropdown-item danger" id="col-menu-delete">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/></svg>
      Delete column
    </div>`;

  document.body.appendChild(menu);
  positionMenu(menu, anchor);

  // Color picker
  menu.querySelector('#col-menu-color')?.addEventListener('click', () => {
    menu.remove();
    showColorPicker(col, board, anchor, onUpdate);
  });

  // Sort cards (by title alphabetically as demo)
  menu.querySelector('#col-menu-sort')?.addEventListener('click', async () => {
    menu.remove();
    const cardsEl = document.querySelector(`[data-cards-col="${col.id}"]`);
    if (!cardsEl) return;
    const cards = [...cardsEl.querySelectorAll('.task-card')];
    cards.sort((a,b) => (a.dataset.title||'').localeCompare(b.dataset.title||''));
    cards.forEach(c => cardsEl.appendChild(c));
    const order = cards.map(c => c.dataset.id).filter(Boolean);
    try {
      await Columns.reorder(board.id, order);
    } catch { showToast('Failed to save order', 'error'); }
  });

  // Clear all cards
  menu.querySelector('#col-menu-clear')?.addEventListener('click', async () => {
    menu.remove();
    if (!confirm(`Clear ALL cards in "${col.name}"? This cannot be undone.`)) return;
    try {
      // Cards have to be deleted one by one via API
      const { Cards } = await import('./api.js');
      const cardsEl = document.querySelector(`[data-cards-col="${col.id}"]`);
      const cardIds = [...(cardsEl?.querySelectorAll('.task-card') || [])].map(c => c.dataset.id);
      await Promise.all(cardIds.map(id => Cards.delete(id)));
      if (cardsEl) cardsEl.innerHTML = '';
      const countEl = document.querySelector(`[data-col="${col.id}"] .column-count`);
      if (countEl) countEl.textContent = '0';
      showToast('Column cleared', 'success');
      onUpdate?.();
    } catch { showToast('Failed to clear column', 'error'); }
  });

  // Delete column
  menu.querySelector('#col-menu-delete')?.addEventListener('click', async () => {
    menu.remove();
    if (!confirm(`Delete column "${col.name}" and ALL its cards?`)) return;
    try {
      await Columns.delete(board.id, col.id);
      document.querySelector(`[data-col="${col.id}"]`)?.remove();
      showToast('Column deleted', 'success');
      onUpdate?.();
    } catch { showToast('Failed to delete column', 'error'); }
  });

  // Close on outside click
  const close = (e) => { if (!menu.contains(e.target) && e.target !== anchor) { menu.remove(); document.removeEventListener('click', close); } };
  setTimeout(() => document.addEventListener('click', close), 10);
}

/* ── Color picker ─────────────────────────────────── */
function showColorPicker(col, board, anchor, onUpdate) {
  const picker = document.createElement('div');
  picker.className = 'dropdown-menu column-context-menu';
  picker.style.cssText = 'position:absolute;z-index:600;padding:10px;display:flex;flex-wrap:wrap;gap:6px;width:160px';
  picker.innerHTML = COLUMN_COLORS.map(color => `
    <button data-color="${color}" style="width:28px;height:28px;background:${color};border:none;border-radius:50%;cursor:pointer;transition:transform .15s" title="${color}"></button>
  `).join('');

  document.body.appendChild(picker);
  positionMenu(picker, anchor);

  picker.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-color]');
    if (!btn) return;
    const color = btn.dataset.color;
    picker.remove();
    try {
      await Columns.update(board.id, col.id, { color });
      col.color = color;
      const dot = document.querySelector(`[data-col="${col.id}"] .column-color-dot`);
      if (dot) dot.style.background = color;
      showToast('Color updated', 'success');
    } catch { showToast('Failed to update color', 'error'); }
  });

  const close = (e) => { if (!picker.contains(e.target) && e.target !== anchor) { picker.remove(); document.removeEventListener('click', close); } };
  setTimeout(() => document.addEventListener('click', close), 10);
}

/* ── Position helper ──────────────────────────────── */
function positionMenu(menu, anchor) {
  const rect = anchor.getBoundingClientRect();
  menu.style.top  = `${rect.bottom + window.scrollY + 4}px`;
  menu.style.left = `${Math.min(rect.left + window.scrollX, window.innerWidth - 220)}px`;
}
