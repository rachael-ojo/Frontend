/**
 * admin.js — Admin panel
 */
import { Admin as AdminAPI, Users } from './api.js';
import { requireAuth, getCurrentUser } from './auth.js';
import {
  showToast, renderAvatar, escapeHtml, formatDateTime,
  timeAgo, navigate, qs, qsa,
} from './helpers.js';

export async function initAdminPage() {
  const user = await requireAuth();
  if (!user) return;

  if (user.role !== 'admin') {
    showToast('Access denied — admins only', 'error');
    navigate('/pages/home.html');
    return;
  }

  await loadStats();
  await loadUsers();
  initNav();
  initCreateUser();
}

/* ── Stats ────────────────────────────────────────── */
async function loadStats() {
  try {
    const stats = await AdminAPI.stats();
    qs('#admin-stat-users')  && (qs('#admin-stat-users').textContent  = stats.totalUsers  || 0);
    qs('#admin-stat-boards') && (qs('#admin-stat-boards').textContent = stats.totalBoards || 0);
    qs('#admin-stat-cards')  && (qs('#admin-stat-cards').textContent  = stats.totalCards  || 0);
    qs('#admin-stat-active') && (qs('#admin-stat-active').textContent = stats.activeToday || 0);
  } catch { /* non-critical */ }
}

/* ── Users table ──────────────────────────────────── */
async function loadUsers() {
  const tbody = qs('#users-tbody');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-3)">Loading…</td></tr>`;

  try {
    const users = await AdminAPI.users();
    const me    = getCurrentUser();

    if (!users.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-3)">No users found.</td></tr>`;
      return;
    }

    tbody.innerHTML = users.map(u => `
      <tr data-user-id="${u.id}">
        <td>
          <div style="display:flex;align-items:center;gap:10px">
            ${renderAvatar(u,'sm')}
            <div>
              <div style="font-weight:600;font-size:13.5px">${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)}</div>
              <div style="font-size:11.5px;color:var(--text-2)">${escapeHtml(u.email)}</div>
            </div>
          </div>
        </td>
        <td><span class="role-badge role-${u.role}">${escapeHtml(u.role)}</span></td>
        <td style="font-size:13px;color:var(--text-2)">${formatDateTime(u.createdAt)}</td>
        <td style="font-size:13px;color:var(--text-2)">${u.lastActiveAt ? timeAgo(u.lastActiveAt) : '—'}</td>
        <td>
          <div class="data-table-actions">
            ${u.id !== me?.id ? `
              <select class="form-input form-select" style="font-size:12px;padding:5px 24px 5px 8px;width:90px" data-role-select="${u.id}">
                <option value="admin"  ${u.role==='admin'  ?'selected':''}>Admin</option>
                <option value="member" ${u.role==='member' ?'selected':''}>Member</option>
                <option value="viewer" ${u.role==='viewer' ?'selected':''}>Viewer</option>
              </select>
              <button class="btn btn-danger btn-sm" data-delete-user="${u.id}">Delete</button>
            ` : '<span style="font-size:12px;color:var(--text-3)">You</span>'}
          </div>
        </td>
      </tr>`).join('');

    // Role change
    tbody.querySelectorAll('[data-role-select]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const userId = sel.dataset.roleSelect;
        try {
          await AdminAPI.updateUser(userId, { role: sel.value });
          showToast('Role updated', 'success');
        } catch { showToast('Failed to update role', 'error'); }
      });
    });

    // Delete user
    tbody.querySelectorAll('[data-delete-user]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this user permanently? This cannot be undone.')) return;
        try {
          await AdminAPI.deleteUser(btn.dataset.deleteUser);
          btn.closest('tr')?.remove();
          showToast('User deleted', 'success');
          loadStats();
        } catch { showToast('Failed to delete user', 'error'); }
      });
    });

  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--red)">Failed to load users.</td></tr>`;
  }
}

/* ── Boards table ─────────────────────────────────── */
async function loadBoards() {
  const tbody = qs('#boards-tbody');
  if (!tbody) return;
  try {
    const boards = await AdminAPI.boards();
    tbody.innerHTML = boards.map(b => `
      <tr>
        <td style="font-weight:600;font-size:13.5px">${escapeHtml(b.name)}</td>
        <td style="font-size:13px;color:var(--text-2)">${escapeHtml(b.owner?.firstName||'')} ${escapeHtml(b.owner?.lastName||'')}</td>
        <td style="font-size:13px">${b.memberCount || 0}</td>
        <td style="font-size:13px">${b.cardCount || 0}</td>
        <td style="font-size:13px;color:var(--text-2)">${formatDateTime(b.createdAt)}</td>
        <td>
          <div class="data-table-actions">
            <a href="/pages/board.html?id=${b.id}" class="btn btn-secondary btn-sm">View</a>
          </div>
        </td>
      </tr>`).join('');
  } catch { showToast('Failed to load boards', 'error'); }
}

/* ── Audit log ────────────────────────────────────── */
async function loadAuditLog() {
  const tbody = qs('#audit-tbody');
  if (!tbody) return;
  try {
    const log = await AdminAPI.auditLog(50);
    tbody.innerHTML = log.map(entry => `
      <tr>
        <td style="font-size:12px;color:var(--text-2)">${formatDateTime(entry.createdAt)}</td>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            ${renderAvatar(entry.user,'sm')}
            <span style="font-size:13px">${escapeHtml(entry.user?.firstName||'')} ${escapeHtml(entry.user?.lastName||'')}</span>
          </div>
        </td>
        <td style="font-size:13px">${escapeHtml(entry.action||'')}</td>
        <td style="font-size:12px;color:var(--text-2);max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(entry.details||'')}</td>
      </tr>`).join('');
  } catch { showToast('Failed to load audit log', 'error'); }
}

/* ── Nav ──────────────────────────────────────────── */
function initNav() {
  const nav = qs('#admin-nav');
  nav?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-admin-nav]');
    if (!btn) return;
    qsa('[data-admin-nav]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    qsa('[data-admin-panel]').forEach(p => p.classList.add('hidden'));
    const panel = qs(`[data-admin-panel="${btn.dataset.adminNav}"]`);
    panel?.classList.remove('hidden');

    switch (btn.dataset.adminNav) {
      case 'users':    await loadUsers();    break;
      case 'boards':   await loadBoards();   break;
      case 'audit':    await loadAuditLog(); break;
      case 'settings': await loadSettings(); break;
    }
  });
}

/* ── Create user ──────────────────────────────────── */
function initCreateUser() {
  const form  = qs('#create-user-form');
  const modal = qs('#create-user-modal');
  const btn   = qs('#create-user-btn');
  if (!form || !modal) return;

  btn?.addEventListener('click', () => modal.classList.remove('hidden'));
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.add('hidden'); });
  modal.querySelector('[data-close]')?.addEventListener('click', () => modal.classList.add('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('[type=submit]');
    submitBtn.disabled = true; submitBtn.innerHTML = '<span class="spinner"></span>';
    try {
      await Users.create?.({
        firstName: qs('#cu-first')?.value.trim(),
        lastName:  qs('#cu-last')?.value.trim(),
        email:     qs('#cu-email')?.value.trim(),
        password:  qs('#cu-password')?.value,
        role:      qs('#cu-role')?.value || 'member',
      }) || await AdminAPI.updateUser('new', {});  // fallback if no create endpoint
      modal.classList.add('hidden');
      form.reset();
      await loadUsers();
      await loadStats();
      showToast('User created', 'success');
    } catch (e) { showToast(e.message || 'Failed to create user', 'error'); }
    finally { submitBtn.disabled = false; submitBtn.textContent = 'Create user'; }
  });
}

/* ── Settings ─────────────────────────────────────── */
async function loadSettings() {
  try {
    const settings = await AdminAPI.settings();
    const form = qs('#admin-settings-form');
    if (!form) return;
    Object.entries(settings).forEach(([key, val]) => {
      const el = form.querySelector(`[name="${key}"]`);
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!val;
      else el.value = val;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      try {
        await AdminAPI.updateSettings(data);
        showToast('Settings saved', 'success');
      } catch { showToast('Failed to save settings', 'error'); }
    });
  } catch {}
}
