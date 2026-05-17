/**
 * dragdrop.js — Native HTML5 drag-and-drop for kanban cards and columns
 */
import { Cards, Columns } from './api.js';
import { showToast, qs, qsa } from './helpers.js';

let _draggedCard   = null;
let _draggedCardId = null;
let _sourceColId   = null;
let _ghost         = null;

/* ─────────────────────────────────────────────────── */
export function initDragDrop() {
  bindCardDrag();
  bindColumnDrop();
}

/* ── Card drag ────────────────────────────────────── */
function bindCardDrag() {
  qsa('.task-card').forEach(card => {
    card.setAttribute('draggable', 'true');

    card.addEventListener('dragstart', onCardDragStart);
    card.addEventListener('dragend',   onCardDragEnd);
  });
}

function onCardDragStart(e) {
  _draggedCard   = e.currentTarget;
  _draggedCardId = _draggedCard.dataset.id;
  _sourceColId   = _draggedCard.closest('[data-cards-col]')?.dataset.cardsCol;

  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', _draggedCardId);

  // slight delay so browser snapshot doesn't show half-opacity card
  setTimeout(() => { if (_draggedCard) _draggedCard.classList.add('dragging'); }, 0);
}

function onCardDragEnd() {
  _draggedCard?.classList.remove('dragging');
  removeGhost();
  qsa('.board-column').forEach(col => col.classList.remove('drag-over'));
  _draggedCard   = null;
  _draggedCardId = null;
  _sourceColId   = null;
}

/* ── Column drop zones ────────────────────────────── */
function bindColumnDrop() {
  qsa('[data-cards-col]').forEach(zone => {
    zone.addEventListener('dragover',  onZoneDragOver);
    zone.addEventListener('dragenter', onZoneDragEnter);
    zone.addEventListener('dragleave', onZoneDragLeave);
    zone.addEventListener('drop',      onZoneDrop);
  });
}

function onZoneDragEnter(e) {
  e.preventDefault();
  const col = e.currentTarget.closest('.board-column');
  col?.classList.add('drag-over');
}

function onZoneDragLeave(e) {
  // only fire when truly leaving the zone (not entering a child)
  if (e.currentTarget.contains(e.relatedTarget)) return;
  const col = e.currentTarget.closest('.board-column');
  col?.classList.remove('drag-over');
}

function onZoneDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';

  const zone = e.currentTarget;
  const afterEl = getDragAfterElement(zone, e.clientY);

  // Show ghost placeholder
  removeGhost();
  _ghost = document.createElement('div');
  _ghost.className = 'task-card drag-ghost';
  _ghost.style.height = (_draggedCard?.offsetHeight || 60) + 'px';

  if (!afterEl) zone.appendChild(_ghost);
  else zone.insertBefore(_ghost, afterEl);
}

function onZoneDrop(e) {
  e.preventDefault();
  const zone      = e.currentTarget;
  const targetCol = zone.closest('.board-column');
  const targetColId = zone.dataset.cardsCol;

  targetCol?.classList.remove('drag-over');
  removeGhost();

  if (!_draggedCard || !_draggedCardId || !targetColId) return;

  // Determine position
  const afterEl   = getDragAfterElement(zone, e.clientY);
  const cards     = [...zone.querySelectorAll('.task-card:not(.dragging)')];
  const afterIdx  = afterEl ? cards.indexOf(afterEl) : cards.length;
  const position  = afterIdx;

  // Move DOM
  if (!afterEl) zone.appendChild(_draggedCard);
  else zone.insertBefore(_draggedCard, afterEl);

  // Update column counts in DOM
  updateColumnCount(_sourceColId, -1);
  updateColumnCount(targetColId, +1);

  // Persist to API
  persistCardMove(_draggedCardId, _sourceColId, targetColId, position);
}

/* ── Helpers ──────────────────────────────────────── */
function getDragAfterElement(container, y) {
  const draggableEls = [...container.querySelectorAll('.task-card:not(.dragging):not(.drag-ghost)')];
  return draggableEls.reduce((closest, child) => {
    const box    = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function removeGhost() {
  _ghost?.remove();
  _ghost = null;
}

function updateColumnCount(colId, delta) {
  if (!colId) return;
  const countEl = qs(`[data-col="${colId}"] .column-count`);
  if (countEl) {
    const current = parseInt(countEl.textContent, 10) || 0;
    countEl.textContent = String(Math.max(0, current + delta));
  }
}

async function persistCardMove(cardId, fromColId, toColId, position) {
  try {
    await Cards.move(cardId, { columnId: toColId, position });
  } catch (e) {
    showToast('Failed to save card position', 'error');
    // Revert is complex — reload the page as fallback
    window.location.reload();
  }
}

/* ── Column reordering (drag column headers) ──────── */
let _draggedCol    = null;
let _draggedColId  = null;

export function initColumnDrag() {
  const wrapper = qs('#board-columns');
  if (!wrapper) return;

  qsa('.column-header', wrapper).forEach(header => {
    header.setAttribute('draggable', 'true');

    header.addEventListener('dragstart', (e) => {
      _draggedCol   = e.currentTarget.closest('.board-column');
      _draggedColId = _draggedCol?.dataset.col;
      e.dataTransfer.effectAllowed = 'move';
      setTimeout(() => _draggedCol?.classList.add('dragging'), 0);
    });

    header.addEventListener('dragend', () => {
      _draggedCol?.classList.remove('dragging');
      _draggedCol   = null;
      _draggedColId = null;
    });
  });

  wrapper.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (!_draggedCol) return;
    const afterCol = getColAfterElement(wrapper, e.clientX);
    if (!afterCol) wrapper.appendChild(_draggedCol);
    else wrapper.insertBefore(_draggedCol, afterCol);
  });

  wrapper.addEventListener('drop', async (e) => {
    e.preventDefault();
    if (!_draggedColId) return;
    const order = [...wrapper.querySelectorAll('.board-column')]
      .map(c => c.dataset.col)
      .filter(Boolean);

    const boardId = qs('#board-name')?.dataset?.boardId ||
                    new URLSearchParams(location.search).get('id');
    if (boardId) {
      try {
        await Columns.reorder(boardId, order);
      } catch { showToast('Failed to save column order', 'error'); }
    }
  });
}

function getColAfterElement(container, x) {
  const cols = [...container.querySelectorAll('.board-column:not(.dragging)')];
  return cols.reduce((closest, child) => {
    const box    = child.getBoundingClientRect();
    const offset = x - box.left - box.width / 2;
    if (offset < 0 && offset > closest.offset) return { offset, element: child };
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}
