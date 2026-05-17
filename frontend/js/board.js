/**
 * board.js — Kanban board page
 */
import { Boards, Columns, Cards, Labels, AI } from './api.js';
import { requireAuth, getCurrentUser } from './auth.js';
import { initDragDrop } from './dragdrop.js';
import { renderCardInColumn, openCardDetail } from './card.js';
import { initColumnActions } from './column.js';
import { initSocket } from './socket.js';
import {
  showToast, renderAvatar, escapeHtml, qs, qsa, setHTML,
  getQueryParam, debounce, navigate,
} from './helpers.js';

let _board   = null;
let _columns = [];
let _labels  = [];

export function getBoard()   { return _board; }
export function getColumns() { return _columns; }
export function getLabels()  { return _labels; }

/* ─────────────────────────────────────────────────── */
export async function initBoardPage() {
  const user = await requireAuth();
  if (!user) return;

  const boardId = getQueryParam('id');
  if (!boardId) { navigate('/pages/home.html'); return; }

  try {
    await loadBoard(boardId);
    initSocket(boardId, onSocketEvent);
    initSearch();
    initBoardMenu(boardId);
    initFilterBar();
    initAIFeatures();
  } catch (e) {
    showToast('Failed to load board', 'error');
    navigate('/pages/home.html');
  }
}

/* ── Load ─────────────────────────────────────────── */
async function loadBoard(boardId) {
  const [board, columns, labels] = await Promise.all([
    Boards.get(boardId),
    Columns.list(boardId),
    Labels.list(boardId),
  ]);

  _board   = board;
  _labels  = labels;

  // Load cards for each column
  _columns = await Promise.all(columns.map(async (col) => {
    const cards = await Cards.list(col.id).catch(() => []);
    return { ...col, cards };
  }));

  renderBoard();
}

/* ── Render ───────────────────────────────────────── */
function renderBoard() {
  // Board name + title
  const nameEl = qs('#board-name');
  if (nameEl) {
    nameEl.value = _board.name;
    nameEl.addEventListener('change', async () => {
      try {
        await Boards.update(_board.id, { name: nameEl.value.trim() });
        _board.name = nameEl.value.trim();
        document.title = `${_board.name} — TaskFlow`;
      } catch { showToast('Failed to rename board', 'error'); }
    });
  }
  document.title = `${_board.name} — TaskFlow`;

  // Members
  renderBoardMembers();

  // Columns
  renderColumns();

  // Drag & Drop
  initDragDrop();

  // Add column btn
  const addColBtn = qs('#add-column-btn');
  addColBtn?.addEventListener('click', addColumn);
}

function renderBoardMembers() {
  const el = qs('#board-members');
  if (!el) return;
  el.innerHTML = (_board.members || []).slice(0, 6).map(m => renderAvatar(m, 'sm')).join('');
}

function renderColumns() {
  const wrapper = qs('#board-columns');
  if (!wrapper) return;

  wrapper.innerHTML = _columns.map(renderColumn).join('');

  _columns.forEach(col => {
    // Card click
    wrapper.querySelectorAll(`[data-col="${col.id}"] .task-card`).forEach(cardEl => {
      cardEl.addEventListener('click', () => {
        const cardId = cardEl.dataset.id;
        openCardDetail(cardId, col, _board, _labels, () => reloadColumn(col.id));
      });
    });

    // Add card
    const addBtn  = wrapper.querySelector(`[data-col="${col.id}"] .column-add-card`);
    const addForm = wrapper.querySelector(`[data-col="${col.id}"] .add-card-form`);
    if (addBtn && addForm) initAddCard(col, addBtn, addForm);

    // Column actions
    initColumnActions(col, _board, async () => {
      const columns = await Columns.list(_board.id);
      _columns = await Promise.all(columns.map(async (c) => {
        const cards = await Cards.list(c.id).catch(() => []);
        return { ...c, cards };
      }));
      renderColumns();
      initDragDrop();
    });
  });

  initDragDrop();
}

function renderColumn(col) {
  const color = col.color || '#64748B';
  const cardsHtml = (col.cards || []).map(c => renderCardInColumn(c, _labels)).join('');
  return `
    <div class="board-column" data-col="${col.id}" id="col-${col.id}">
      <div class="column-header">
        <span class="column-color-dot" style="background:${escapeHtml(color)}"></span>
        <input class="column-title-input" value="${escapeHtml(col.name)}" data-col-id="${col.id}" readonly
          onclick="this.readOnly=false" onblur="this.readOnly=true">
        <span class="column-count">${col.cards?.length || 0}</span>
        <button class="btn-icon column-menu-btn" data-col-menu="${col.id}" title="Column options">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="19" r="1.5"/></svg>
        </button>
      </div>
      <div class="column-cards" data-cards-col="${col.id}">${cardsHtml}</div>
      <button class="column-add-card">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        Add card
      </button>
      <div class="add-card-form hidden">
        <textarea class="add-card-textarea" placeholder="Card title…" rows="2"></textarea>
        <div class="add-card-actions">
          <button class="btn btn-primary btn-sm save-card-btn">Add</button>
          <button class="btn btn-ghost btn-sm cancel-card-btn">Cancel</button>
          <button class="btn btn-ghost btn-sm ai-card-btn" title="AI suggest description">✨</button>
        </div>
      </div>
    </div>`;
}

/* ── Add card inline ──────────────────────────────── */
function initAddCard(col, addBtn, addForm) {
  const textarea  = addForm.querySelector('.add-card-textarea');
  const saveBtn   = addForm.querySelector('.save-card-btn');
  const cancelBtn = addForm.querySelector('.cancel-card-btn');
  const aiBtn     = addForm.querySelector('.ai-card-btn');

  addBtn.addEventListener('click', () => {
    addForm.classList.remove('hidden');
    addBtn.classList.add('hidden');
    textarea.focus();
  });

  cancelBtn.addEventListener('click', () => {
    addForm.classList.add('hidden');
    addBtn.classList.remove('hidden');
    textarea.value = '';
  });

  aiBtn?.addEventListener('click', async () => {
    const title = textarea.value.trim();
    if (!title) { showToast('Enter a title first', 'warning'); return; }
    aiBtn.disabled = true;
    aiBtn.innerHTML = '…';
    try {
      const desc = await AI.suggestDescription(title, col.name, _board.name);
      showToast('Description generated — open card to view', 'success');
      aiBtn.dataset.aiDesc = desc;
    } catch { showToast('AI failed', 'error'); }
    finally { aiBtn.disabled = false; aiBtn.textContent = '✨'; }
  });

  saveBtn.addEventListener('click', () => saveCard(col, addForm, addBtn, textarea, aiBtn));

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      saveCard(col, addForm, addBtn, textarea, aiBtn);
    }
    if (e.key === 'Escape') cancelBtn.click();
  });
}

async function saveCard(col, addForm, addBtn, textarea, aiBtn) {
  const title = textarea.value.trim();
  if (!title) return;

  try {
    const card = await Cards.create(col.id, {
      title,
      description: aiBtn?.dataset.aiDesc || '',
    });
    // Append to column cards list
    const cardsList = qs(`[data-cards-col="${col.id}"]`);
    const tempDiv   = document.createElement('div');
    tempDiv.innerHTML = renderCardInColumn(card, _labels);
    const cardEl = tempDiv.firstElementChild;
    cardEl.addEventListener('click', () => openCardDetail(card.id, col, _board, _labels, () => reloadColumn(col.id)));
    cardsList?.appendChild(cardEl);
    initDragDrop();

    // Update count
    const countEl = qs(`[data-col="${col.id}"] .column-count`);
    if (countEl) countEl.textContent = String((parseInt(countEl.textContent)||0)+1);

    textarea.value = '';
    if (aiBtn) delete aiBtn.dataset.aiDesc;
    addForm.classList.add('hidden');
    addBtn.classList.remove('hidden');

    // Update local state
    const colState = _columns.find(c => c.id === col.id);
    if (colState) colState.cards = [...(colState.cards||[]), card];

  } catch (e) {
    showToast(e.message || 'Failed to add card', 'error');
  }
}

/* ── Reload a single column's cards ──────────────── */
export async function reloadColumn(colId) {
  const cards    = await Cards.list(colId);
  const colState = _columns.find(c => c.id === colId);
  if (colState) colState.cards = cards;

  const cardsEl = qs(`[data-cards-col="${colId}"]`);
  if (!cardsEl) return;
  cardsEl.innerHTML = cards.map(c => renderCardInColumn(c, _labels)).join('');
  cardsEl.querySelectorAll('.task-card').forEach(cardEl => {
    cardEl.addEventListener('click', () => {
      const col = _columns.find(c => c.id === colId);
      openCardDetail(cardEl.dataset.id, col, _board, _labels, () => reloadColumn(colId));
    });
  });
  initDragDrop();

  const countEl = qs(`[data-col="${colId}"] .column-count`);
  if (countEl) countEl.textContent = String(cards.length);
}

/* ── Add column ───────────────────────────────────── */
async function addColumn() {
  const name = prompt('Column name:');
  if (!name?.trim()) return;
  try {
    const col = await Columns.create(_board.id, { name: name.trim() });
    col.cards = [];
    _columns.push(col);
    renderColumns();
    showToast('Column added', 'success');
  } catch (e) {
    showToast(e.message || 'Failed to add column', 'error');
  }
}

/* ── Search / filter ──────────────────────────────── */
function initSearch() {
  const input = qs('#board-search');
  if (!input) return;
  input.addEventListener('input', debounce(() => {
    const q = input.value.toLowerCase().trim();
    qsa('.task-card').forEach(card => {
      const title = (card.dataset.title || '').toLowerCase();
      card.style.display = (!q || title.includes(q)) ? '' : 'none';
    });
  }, 200));
}

function initFilterBar() {
  // Priority filter buttons
  qsa('[data-filter-priority]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.filterPriority;
      btn.classList.toggle('active');
      const activeFilters = qsa('[data-filter-priority].active').map(b => b.dataset.filterPriority);
      qsa('.task-card').forEach(card => {
        const priority = card.dataset.priority || '';
        card.style.display = (!activeFilters.length || activeFilters.includes(priority)) ? '' : 'none';
      });
    });
  });
}

/* ── Board menu ───────────────────────────────────── */
function initBoardMenu(boardId) {
  const menuBtn = qs('#board-menu-btn');
  const menu    = qs('#board-menu');
  menuBtn?.addEventListener('click', e => { e.stopPropagation(); menu?.classList.toggle('hidden'); });

  qs('#rename-board')?.addEventListener('click', () => { qs('#board-name')?.focus(); menu?.classList.add('hidden'); });

  qs('#delete-board')?.addEventListener('click', async () => {
    if (!confirm(`Delete board "${_board.name}"? This cannot be undone.`)) return;
    try {
      await Boards.delete(boardId);
      showToast('Board deleted', 'success');
      navigate('/pages/home.html');
    } catch (e) { showToast('Failed to delete board', 'error'); }
  });

  qs('#manage-members')?.addEventListener('click', () => {
    navigate(`/pages/members.html?boardId=${boardId}`);
  });
}

/* ── AI features ──────────────────────────────────── */
function initAIFeatures() {
  const aiSummaryBtn = qs('#ai-board-summary');
  aiSummaryBtn?.addEventListener('click', async () => {
    aiSummaryBtn.disabled = true;
    aiSummaryBtn.textContent = '…';
    try {
      const activity = await Boards.activity(_board.id);
      const summary  = await AI.summarizeActivity(activity);
      alert(`Board Summary:\n\n${summary}`);
    } catch { showToast('AI summary failed', 'error'); }
    finally { aiSummaryBtn.disabled = false; aiSummaryBtn.textContent = '✨ AI'; }
  });
}

/* ── Socket events ────────────────────────────────── */
function onSocketEvent(event) {
  switch (event.type) {
    case 'card:moved':
    case 'card:created':
    case 'card:deleted':
      reloadColumn(event.columnId).catch(() => {});
      if (event.fromColumnId) reloadColumn(event.fromColumnId).catch(() => {});
      break;
    case 'card:updated':
      reloadColumn(event.columnId).catch(() => {});
      break;
    case 'column:created':
    case 'column:deleted':
    case 'column:updated':
      loadBoard(_board.id).catch(() => {});
      break;
    case 'member:added':
    case 'member:removed':
      Boards.get(_board.id).then(b => { _board = b; renderBoardMembers(); }).catch(() => {});
      break;
  }
}
