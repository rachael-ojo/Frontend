/**
 * members.js — Board members management page
 */
import { Boards, Users, AI } from './api.js';
import { requireAuth, getCurrentUser } from './auth.js';
import {
  showToast, renderAvatar, escapeHtml, timeAgo,
  getQueryParam, navigate, qs, debounce,
} from './helpers.js';

export async function initMembersPage() {
  const user = await requireAuth();
  if (!user) return;

  const boardId = getQueryParam('boardId');
  if (!boardId) { navigate('/pages/home.html'); return; }

  try {
    const [board, members] = await Promise.all([
      Boards.get(boardId),
      Boards.members(boardId),
    ]);

    qs('#board-name-title') && (qs('#board-name-title').textContent = board.name);
    renderMembers(members, board, user);
    initInviteSearch(boardId, members, board, user);
  } catch (e) {
    showToast('Failed to load members', 'error');
  }
}

function renderMembers(members, board, currentUser) {
  const list = qs('#members-list');
  if (!list) return;
  const isOwner = board.ownerId === currentUser.id;

  list.innerHTML = members.map(m => `
    <div class="data-table-row" style="display:flex;align-items:center;gap:14px;padding:14px 0;border-bottom:1px solid var(--border)">
      <div class="avatar-wrapper">${renderAvatar(m.user,'md')}<span class="avatar-status online"></span></div>
      <div style="flex:1">
        <div style="font-weight:700;font-size:14px">${escapeHtml(m.user.firstName)} ${escapeHtml(m.user.lastName)}</div>
        <div style="font-size:12.5px;color:var(--text-2)">${escapeHtml(m.user.email)}</div>
      </div>
      <span class="role-badge role-${m.role}">${escapeHtml(m.role)}</span>
      ${isOwner && m.user.id !== currentUser.id ? `
        <select class="form-input form-select" style="width:110px;font-size:13px;padding:6px 28px 6px 8px" data-member-id="${m.user.id}" data-board-id="${board.id}">
          <option value="admin"  ${m.role==='admin' ?'selected':''}>Admin</option>
          <option value="member" ${m.role==='member'?'selected':''}>Member</option>
          <option value="viewer" ${m.role==='viewer'?'selected':''}>Viewer</option>
        </select>
        <button class="btn btn-danger btn-sm" data-remove-member="${m.user.id}" data-board-id="${board.id}">Remove</button>
      ` : ''}
    </div>`).join('');

  // Role change
  list.querySelectorAll('select[data-member-id]').forEach(sel => {
    sel.addEventListener('change', async () => {
      try {
        await Boards.addMember(sel.dataset.boardId, sel.dataset.memberId, sel.value);
        showToast('Role updated', 'success');
      } catch { showToast('Failed to update role', 'error'); }
    });
  });

  // Remove
  list.querySelectorAll('[data-remove-member]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Remove this member from the board?')) return;
      try {
        await Boards.removeMember(btn.dataset.boardId, btn.dataset.removeMember);
        const [updatedMembers] = await Promise.all([Boards.members(board.id)]);
        renderMembers(updatedMembers, board, currentUser);
        showToast('Member removed', 'success');
      } catch { showToast('Failed to remove member', 'error'); }
    });
  });
}

function initInviteSearch(boardId, currentMembers, board, currentUser) {
  const input   = qs('#invite-search');
  const results = qs('#invite-results');
  const roleEl  = qs('#invite-role');
  if (!input || !results) return;

  input.addEventListener('input', debounce(async () => {
    const q = input.value.trim();
    if (!q) { results.classList.add('hidden'); return; }
    try {
      const users = await Users.search(q);
      const memberIds = new Set(currentMembers.map(m => m.user.id));
      const filtered  = users.filter(u => !memberIds.has(u.id));
      if (!filtered.length) { results.innerHTML = '<div style="padding:10px;color:var(--text-3);font-size:13px">No users found</div>'; results.classList.remove('hidden'); return; }
      results.innerHTML = filtered.slice(0,6).map(u => `
        <button class="dropdown-item" data-user-id="${u.id}">
          ${renderAvatar(u,'sm')} ${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)} <span style="font-size:11px;color:var(--text-3)">${escapeHtml(u.email)}</span>
        </button>`).join('');
      results.classList.remove('hidden');
    } catch { results.classList.add('hidden'); }
  }, 300));

  results.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-user-id]');
    if (!btn) return;
    const userId = btn.dataset.userId;
    const role   = roleEl?.value || 'member';
    try {
      await Boards.addMember(boardId, userId, role);
      results.classList.add('hidden');
      input.value = '';
      const [updatedMembers] = await Promise.all([Boards.members(boardId)]);
      renderMembers(updatedMembers, board, currentUser);
      showToast('Member added!', 'success');
    } catch (e) { showToast(e.message || 'Failed to add member', 'error'); }
  });

  document.addEventListener('click', (e) => {
    if (!input.contains(e.target) && !results.contains(e.target)) results.classList.add('hidden');
  });
}
