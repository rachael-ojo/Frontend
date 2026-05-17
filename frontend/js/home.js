/**
 * home.js — Dashboard / home page logic
 */
import { Boards, AI } from './api.js';
import { requireAuth, getCurrentUser } from './auth.js';
import { renderNavbar } from './router.js';
import {
  showToast, renderAvatar, timeAgo, formatDate,
  escapeHtml, qs, setHTML, openModal, closeModal, initModalClose,
} from './helpers.js';

/* ─────────────────────────────────────────────────── */
export async function initHomePage() {
  const user = await requireAuth();
  if (!user) return;

  renderNavbar();
  setHTML('#user-greeting', `Welcome back, <strong>${escapeHtml(user.firstName)}</strong> 👋`);

  await Promise.all([loadStats(), loadBoards(), loadRecentActivity()]);
  initCreateBoard();
  initAISummary();
}

/* ── Stats ────────────────────────────────────────── */
async function loadStats() {
  try {
    const boards = await Boards.list();
    const totalBoards = boards.length;
    const myBoards    = boards.filter(b => b.ownerId === getCurrentUser()?.id).length;
    const totalCards  = boards.reduce((s, b) => s + (b.cardCount || 0), 0);
    const dueToday    = boards.reduce((s, b) => s + (b.dueTodayCount || 0), 0);

    setHTML('#stat-boards', String(totalBoards));
    setHTML('#stat-my-boards', String(myBoards));
    setHTML('#stat-cards', String(totalCards));
    setHTML('#stat-due', String(dueToday));
  } catch (e) {
    console.error('Stats error:', e);
  }
}

/* ── Boards grid ──────────────────────────────────── */
async function loadBoards() {
  const grid = qs('#boards-grid');
  if (!grid) return;

  try {
    const boards = await Boards.list();

    if (!boards.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
          <h3>No boards yet</h3>
          <p>Create your first board to start organizing your team's work.</p>
        </div>`;
      return;
    }

    grid.innerHTML = boards.map(renderBoardCard).join('');
    grid.querySelectorAll('.board-card').forEach(card => {
      card.addEventListener('click', () => {
        window.location.href = `/pages/board.html?id=${card.dataset.id}`;
      });
    });
  } catch (e) {
    showToast('Failed to load boards', 'error');
  }
}

function renderBoardCard(board) {
  const colors = ['#2563EB','#7C3AED','#059669','#D97706','#DC2626','#0891B2'];
  const color  = board.color || colors[board.id % colors.length] || colors[0];
  const emoji  = board.emoji || '📋';

  const membersHtml = (board.members || []).slice(0,4).map(m =>
    renderAvatar(m, 'sm')).join('');
  const extra = (board.memberCount || 0) > 4
    ? `<div class="avatar avatar-sm avatar-color-9">+${(board.memberCount)-4}</div>` : '';

  return `
    <div class="board-card" data-id="${board.id}" role="button" tabindex="0">
      <div class="board-card-cover" style="background:${escapeHtml(color)}">
        <div class="board-card-cover-inner">${escapeHtml(emoji)}</div>
      </div>
      <div class="board-card-body">
        <div class="board-card-name">${escapeHtml(board.name)}</div>
        <div class="board-card-meta">
          <div class="board-card-members">${membersHtml}${extra}</div>
          <span>${board.cardCount || 0} cards</span>
        </div>
      </div>
    </div>`;
}

/* ── Recent activity ──────────────────────────────── */
async function loadRecentActivity() {
  const list = qs('#recent-activity');
  if (!list) return;

  try {
    // Aggregate activity from all boards (first 3)
    const boards = await Boards.list();
    const topBoards = boards.slice(0, 3);
    const activityArrays = await Promise.all(topBoards.map(b => Boards.activity(b.id).catch(() => [])));
    const all = activityArrays.flat().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 10);

    if (!all.length) {
      list.innerHTML = `<p class="text-muted text-sm" style="padding:12px 0">No recent activity.</p>`;
      return;
    }
    list.innerHTML = all.map(a => `
      <div class="activity-entry">
        ${renderAvatar(a.user, 'sm')}
        <div class="activity-body">
          <div class="activity-desc"><strong>${escapeHtml(a.user?.firstName)}</strong> ${escapeHtml(a.description)}</div>
          <div class="activity-ts">${timeAgo(a.createdAt)}</div>
        </div>
      </div>`).join('');
  } catch (e) {
    list.innerHTML = `<p class="text-muted text-sm" style="padding:12px 0">Could not load activity.</p>`;
  }
}

/* ── Create board modal ───────────────────────────── */
function initCreateBoard() {
  const btn     = qs('#create-board-btn');
  const overlay = qs('#create-board-modal');
  const form    = qs('#create-board-form');
  const nameEl  = qs('#board-name');
  const emojiEl = qs('#board-emoji');
  const aiDescBtn = qs('#ai-desc-btn');
  const descEl  = qs('#board-desc');
  const submitBtn = qs('#create-board-submit');
  if (!btn || !overlay) return;

  btn.addEventListener('click', () => overlay.classList.remove('hidden'));
  initModalClose('create-board-modal');
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.classList.add('hidden'); });

  // Emoji picker quick row
  const emojis = ['📋','🚀','💡','🎯','🔥','⚡','🛠','📊','🎨','🌟'];
  const emojiRow = qs('#emoji-row');
  if (emojiRow) {
    emojiRow.innerHTML = emojis.map(em =>
      `<button type="button" class="emoji-opt" data-emoji="${em}" style="font-size:22px;background:none;border:none;cursor:pointer;padding:4px;border-radius:6px;transition:background .12s">${em}</button>`
    ).join('');
    emojiRow.addEventListener('click', e => {
      const btn = e.target.closest('.emoji-opt');
      if (btn) {
        emojiEl.value = btn.dataset.emoji;
        qs('#emoji-preview').textContent = btn.dataset.emoji;
        emojiRow.querySelectorAll('.emoji-opt').forEach(b => b.style.background = '');
        btn.style.background = 'var(--blue-light)';
      }
    });
  }

  aiDescBtn?.addEventListener('click', async () => {
    const name = nameEl?.value.trim();
    if (!name) { showToast('Enter a board name first', 'warning'); return; }
    aiDescBtn.disabled = true;
    aiDescBtn.innerHTML = '<span class="spinner spinner-dark"></span>';
    try {
      descEl.value = await AI.generateBoardDescription(name);
    } catch { showToast('AI suggestion failed', 'error'); }
    finally { aiDescBtn.disabled = false; aiDescBtn.textContent = '✨ AI suggest'; }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Creating…';
    try {
      const board = await Boards.create({
        name:        nameEl.value.trim(),
        description: descEl?.value.trim(),
        emoji:       emojiEl?.value || '📋',
      });
      showToast('Board created!', 'success');
      overlay.classList.add('hidden');
      window.location.href = `/pages/board.html?id=${board.id}`;
    } catch (err) {
      showToast(err.message || 'Failed to create board', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create board';
    }
  });
}

/* ── AI summary ───────────────────────────────────── */
async function initAISummary() {
  const btn   = qs('#ai-summary-btn');
  const box   = qs('#ai-summary-box');
  if (!btn || !box) return;

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner spinner-dark"></span> Generating…';
    box.classList.remove('hidden');
    box.textContent = 'Analyzing activity…';

    try {
      const boards = await Boards.list();
      const firstBoard = boards[0];
      if (!firstBoard) { box.textContent = 'No boards to summarize.'; return; }
      const activity = await Boards.activity(firstBoard.id);
      const summary  = await AI.summarizeActivity(activity);
      box.textContent = summary;
    } catch (e) {
      box.textContent = 'Could not generate summary.';
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ AI Summary';
    }
  });
}
