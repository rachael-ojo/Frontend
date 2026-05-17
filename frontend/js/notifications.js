/**
 * notifications.js — Notifications page and bell badge
 */
import { Notifications as NotifAPI } from './api.js';
import { requireAuth } from './auth.js';
import { showToast, escapeHtml, timeAgo, qs, navigate } from './helpers.js';

/* ── Badge update (called from navbar) ────────────── */
export async function updateNotifBadge() {
  try {
    const notifs  = await NotifAPI.list();
    const unread  = notifs.filter(n => !n.read).length;
    const badge   = qs('#notif-badge');
    if (badge) badge.classList.toggle('hidden', unread === 0);
  } catch {}
}

/* ── Full notifications page ──────────────────────── */
export async function initNotificationsPage() {
  const user = await requireAuth();
  if (!user) return;

  let all = [];
  try {
    all = await NotifAPI.list();
  } catch { showToast('Failed to load notifications', 'error'); }

  renderNotifications(all, 'all');
  initTabs(all);
  initMarkAllRead(all);
}

function initTabs(all) {
  const tabs = qs('#notif-tabs');
  tabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    tabs.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderNotifications(all, btn.dataset.tab);
  });
}

function renderNotifications(all, filter) {
  const list = qs('#notif-list');
  if (!list) return;

  const filtered = filter === 'unread' ? all.filter(n => !n.read) : all;

  if (!filtered.length) {
    list.innerHTML = `
      <div class="empty-state">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>
        <h3>All caught up!</h3>
        <p>No ${filter === 'unread' ? 'unread ' : ''}notifications.</p>
      </div>`;
    return;
  }

  list.innerHTML = filtered.map(n => renderNotifItem(n)).join('');

  // Mark read on click
  list.querySelectorAll('.notif-item').forEach(item => {
    item.addEventListener('click', async () => {
      const id = item.dataset.notifId;
      if (!item.classList.contains('unread')) return;
      try {
        await NotifAPI.markRead(id);
        item.classList.remove('unread');
        item.querySelector('.notif-unread-dot')?.remove();
        // Update badge
        updateNotifBadge();
      } catch {}
    });
  });

  // Delete buttons
  list.querySelectorAll('.notif-delete').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.notifId;
      try {
        await NotifAPI.delete(id);
        btn.closest('.notif-item')?.remove();
      } catch { showToast('Failed to delete notification', 'error'); }
    });
  });
}

function renderNotifItem(n) {
  const ICONS = {
    card_comment:  '💬',
    card_assigned: '👤',
    card_due:      '📅',
    board_invite:  '📋',
    mention:       '@',
    default:       '🔔',
  };
  const icon = ICONS[n.type] || ICONS.default;

  return `
    <div class="notif-item ${n.read ? '' : 'unread'}" data-notif-id="${n.id}">
      ${!n.read ? '<span class="notif-unread-dot"></span>' : ''}
      <div class="notif-icon">${icon}</div>
      <div class="notif-content">
        <div class="notif-text">${escapeHtml(n.message)}</div>
        <div class="notif-meta">${timeAgo(n.createdAt)}${n.boardName ? ` · ${escapeHtml(n.boardName)}` : ''}</div>
      </div>
      <button class="btn-icon notif-delete notif-action" data-notif-id="${n.id}" title="Dismiss">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>`;
}

function initMarkAllRead(all) {
  qs('#mark-all-read')?.addEventListener('click', async () => {
    try {
      await NotifAPI.markAllRead();
      qs('#notif-list')?.querySelectorAll('.notif-item').forEach(el => {
        el.classList.remove('unread');
        el.querySelector('.notif-unread-dot')?.remove();
      });
      updateNotifBadge();
      showToast('All marked as read', 'success');
    } catch { showToast('Failed', 'error'); }
  });
}
