/**
 * profile.js — User profile page
 */
import { Users, Activity } from './api.js';
import { requireAuth, getCurrentUser, logout } from './auth.js';
import { renderActivityFeed } from './activity.js';
import {
  showToast, renderAvatar, escapeHtml, formatDate,
  getQueryParam, qs, navigate,
} from './helpers.js';

export async function initProfilePage() {
  const me = await requireAuth();
  if (!me) return;

  const userId = getQueryParam('id') || me.id;
  const isOwn  = String(userId) === String(me.id);

  try {
    const [user, activityFeed] = await Promise.all([
      Users.get(userId),
      Activity.user(userId, 20).catch(() => []),
    ]);

    renderProfile(user, isOwn);
    renderUserActivity(activityFeed);
    if (isOwn) initEditForm(user);
    initTabs();
    initAvatarUpload(user, isOwn);
  } catch (e) {
    showToast('Failed to load profile', 'error');
    navigate('/pages/home.html');
  }
}

function renderProfile(user, isOwn) {
  // Avatar
  const avatarEl = qs('#profile-avatar');
  if (avatarEl) avatarEl.innerHTML = renderAvatar(user, '2xl');

  // Name / role / meta
  qs('#profile-name') && (qs('#profile-name').textContent = `${user.firstName} ${user.lastName}`);
  qs('#profile-role') && (qs('#profile-role').textContent = user.role || 'Member');
  qs('#profile-email') && (qs('#profile-email').textContent = user.email || '');
  qs('#profile-joined') && (qs('#profile-joined').textContent = `Joined ${formatDate(user.createdAt)}`);

  if (isOwn) qs('#edit-profile-btn')?.classList.remove('hidden');
  if (isOwn) qs('#logout-btn')?.addEventListener('click', () => logout());
}

function renderUserActivity(feed) {
  const el = qs('#profile-activity');
  if (el) el.innerHTML = renderActivityFeed(feed);
}

function initTabs() {
  const tabs = qs('#profile-tabs');
  tabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    tabs.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('[data-tab-panel]').forEach(p => {
      p.classList.toggle('hidden', p.dataset.tabPanel !== btn.dataset.tab);
    });
  });
}

function initEditForm(user) {
  const form      = qs('#edit-profile-form');
  const editBtn   = qs('#edit-profile-btn');
  const cancelBtn = qs('#cancel-edit-btn');
  const saveBtn   = qs('#save-profile-btn');
  const section   = qs('#edit-profile-section');
  if (!form) return;

  // Populate
  qs('#ef-first')?.setAttribute('value', user.firstName || '');
  qs('#ef-last')?.setAttribute('value', user.lastName || '');
  qs('#ef-email')?.setAttribute('value', user.email || '');
  qs('#ef-title')?.setAttribute('value', user.title || '');
  qs('#ef-bio') && (qs('#ef-bio').value = user.bio || '');

  editBtn?.addEventListener('click', () => section?.classList.remove('hidden'));
  cancelBtn?.addEventListener('click', () => section?.classList.add('hidden'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner"></span> Saving…';
    try {
      const updated = await Users.update(user.id, {
        firstName: qs('#ef-first')?.value.trim(),
        lastName:  qs('#ef-last')?.value.trim(),
        email:     qs('#ef-email')?.value.trim(),
        title:     qs('#ef-title')?.value.trim(),
        bio:       qs('#ef-bio')?.value.trim(),
      });
      renderProfile(updated.user || updated, true);
      section?.classList.add('hidden');
      showToast('Profile updated!', 'success');
    } catch (e) {
      showToast(e.message || 'Failed to save profile', 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save changes';
    }
  });

  // Change password
  qs('#change-password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPass = qs('#cp-current')?.value;
    const newPass     = qs('#cp-new')?.value;
    const confirmPass = qs('#cp-confirm')?.value;
    if (newPass !== confirmPass) { showToast('Passwords do not match', 'error'); return; }
    if (newPass.length < 8)     { showToast('Password must be 8+ chars', 'error'); return; }
    const cpBtn = qs('#change-password-btn');
    cpBtn.disabled = true; cpBtn.innerHTML = '<span class="spinner"></span>';
    try {
      await Users.update(user.id, { currentPassword: currentPass, newPassword: newPass });
      qs('#cp-current').value = '';
      qs('#cp-new').value     = '';
      qs('#cp-confirm').value = '';
      showToast('Password changed!', 'success');
    } catch (e) { showToast(e.message || 'Failed to change password', 'error'); }
    finally { cpBtn.disabled = false; cpBtn.textContent = 'Change password'; }
  });
}

function initAvatarUpload(user, isOwn) {
  if (!isOwn) return;
  const input = qs('#avatar-file-input');
  const editBtn = qs('#profile-avatar-edit');
  editBtn?.addEventListener('click', () => input?.click());
  input?.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { showToast('Max file size is 5MB', 'error'); return; }
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const result = await Users.updateAvatar(user.id, fd);
      const avatarEl = qs('#profile-avatar');
      if (avatarEl) avatarEl.innerHTML = renderAvatar(result.user || result, '2xl');
      showToast('Avatar updated!', 'success');
    } catch { showToast('Failed to upload avatar', 'error'); }
  });
}
