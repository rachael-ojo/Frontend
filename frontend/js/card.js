/**
 * card.js — Card rendering (inline) and card-detail modal
 */
import { Cards, Comments, Checklists, Attachments, Activity, AI } from './api.js';
import { getCurrentUser } from './auth.js';
import { renderLabels } from './labels.js';
import { renderComments, initCommentForm } from './comments.js';
import { renderActivityFeed } from './activity.js';
import {
  showToast, renderAvatar, escapeHtml, timeAgo, formatDate,
  priorityDot, isDueSoon, isOverdue, qs, qsa, debounce,
  nl2br, contrastColor,
} from './helpers.js';

/* ── Inline card rendering (in column) ───────────── */
export function renderCardInColumn(card, allLabels = []) {
  const cardLabels = (card.labels || []).map(l => {
    const label = allLabels.find(al => al.id === l.id) || l;
    return `<span class="label-pill" style="background:${escapeHtml(label.color)};color:${contrastColor(label.color||'#ccc')}">${escapeHtml(label.name)}</span>`;
  }).join('');

  const membersHtml = (card.members || []).slice(0,3).map(m => renderAvatar(m, 'xs')).join('');

  const dueDateHtml = card.dueDate ? (() => {
    const cls = isOverdue(card.dueDate) ? 'overdue' : isDueSoon(card.dueDate) ? 'soon' : '';
    const icon = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
    return `<span class="task-card-badge ${cls}">${icon}${formatDate(card.dueDate)}</span>`;
  })() : '';

  const commentCount = card.commentCount || 0;
  const checkCount   = card.checklistItemCount || 0;
  const checkDone    = card.checklistItemDoneCount || 0;

  return `
    <div class="task-card" data-id="${card.id}" data-title="${escapeHtml(card.title)}" data-priority="${escapeHtml(card.priority||'')}">
      ${card.priority ? `<span class="task-card-priority priority-${card.priority}"></span>` : ''}
      ${cardLabels ? `<div class="task-card-labels">${cardLabels}</div>` : ''}
      <div class="task-card-title">${escapeHtml(card.title)}</div>
      <div class="task-card-meta">
        <div class="task-card-badges">
          ${dueDateHtml}
          ${commentCount ? `<span class="task-card-badge"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>${commentCount}</span>` : ''}
          ${checkCount   ? `<span class="task-card-badge"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>${checkDone}/${checkCount}</span>` : ''}
        </div>
        <div class="task-card-members">${membersHtml}</div>
      </div>
    </div>`;
}

/* ── Open card detail modal ───────────────────────── */
export async function openCardDetail(cardId, col, board, allLabels, onUpdate) {
  const overlay = qs('#card-detail-modal');
  if (!overlay) return;
  overlay.classList.remove('hidden');
  overlay.querySelector('.modal')?.scrollTo(0, 0);

  // Show skeleton
  const body = overlay.querySelector('#card-detail-body');
  if (body) body.innerHTML = `<div style="padding:24px;color:var(--text-3)">Loading card…</div>`;

  try {
    const [card, comments, checklists, attachments, activityFeed] = await Promise.all([
      Cards.get(cardId),
      Comments.list(cardId),
      Checklists.list(cardId),
      Attachments.list(cardId),
      Activity.card(cardId),
    ]);

    renderCardDetail(card, col, board, allLabels, comments, checklists, attachments, activityFeed, onUpdate);
  } catch (e) {
    showToast('Failed to load card', 'error');
    overlay.classList.add('hidden');
  }

  // Close handlers
  overlay.onclick = (e) => { if (e.target === overlay) overlay.classList.add('hidden'); };
  overlay.querySelector('[data-close="card-detail-modal"]')?.addEventListener('click', () => {
    overlay.classList.add('hidden');
  }, { once: true });
}

/* ── Render card detail ───────────────────────────── */
function renderCardDetail(card, col, board, allLabels, comments, checklists, attachments, activityFeed, onUpdate) {
  const overlay = qs('#card-detail-modal');
  const body    = overlay?.querySelector('#card-detail-body');
  if (!body) return;

  const labelsHtml = renderLabels(card.labels || [], allLabels);

  body.innerHTML = `
    <div class="card-detail-layout">
      <!-- MAIN -->
      <div class="card-detail-main">
        <!-- Title -->
        <div>
          <textarea id="cd-title" class="card-title-input" rows="2">${escapeHtml(card.title)}</textarea>
          <div style="font-size:12px;color:var(--text-3);margin-top:4px;padding-left:8px">
            in <strong>${escapeHtml(col?.name||'')}</strong> · ${escapeHtml(board?.name||'')}
          </div>
        </div>

        <!-- Labels -->
        <div>
          <div class="card-section-title">Labels</div>
          <div id="cd-labels-strip" class="card-labels-strip">${labelsHtml}</div>
        </div>

        <!-- Description -->
        <div>
          <div class="card-section-title" style="display:flex;align-items:center;justify-content:space-between">
            Description
            <button class="btn btn-ghost btn-sm" id="ai-desc-btn">✨ AI suggest</button>
          </div>
          <textarea id="cd-desc" class="form-input form-textarea card-desc-area" placeholder="Add a description…">${escapeHtml(card.description||'')}</textarea>
        </div>

        <!-- Checklists -->
        <div id="cd-checklists">${renderChecklists(checklists)}</div>

        <!-- Add checklist -->
        <div>
          <button class="btn btn-secondary btn-sm" id="add-checklist-btn">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>
            Add checklist
          </button>
        </div>

        <!-- Attachments -->
        ${attachments.length ? `
        <div>
          <div class="card-section-title">Attachments</div>
          <div id="cd-attachments">${renderAttachments(attachments)}</div>
        </div>` : ''}

        <!-- Comments -->
        <div>
          <div class="card-section-title">Comments (${comments.length})</div>
          <div id="cd-comments">${renderComments(comments)}</div>
          <div class="comment-input-row" style="margin-top:12px">
            ${renderAvatar(getCurrentUser(), 'sm')}
            <div style="flex:1;display:flex;flex-direction:column;gap:6px">
              <textarea id="cd-comment-input" class="comment-textarea" placeholder="Write a comment…" rows="1"></textarea>
              <div style="display:flex;gap:6px">
                <button class="btn btn-primary btn-sm" id="cd-comment-submit">Post</button>
                <button class="btn btn-ghost btn-sm" id="ai-reply-btn">✨ AI reply</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Activity -->
        <div>
          <div class="card-section-title">Activity</div>
          <div id="cd-activity">${renderActivityFeed(activityFeed)}</div>
        </div>
      </div>

      <!-- SIDEBAR -->
      <div class="card-detail-sidebar">
        <!-- Priority -->
        <div>
          <div class="card-section-title">Priority</div>
          <select id="cd-priority" class="form-input form-select" style="font-size:13px;padding:7px 32px 7px 10px">
            <option value="">None</option>
            <option value="high"   ${card.priority==='high'   ?'selected':''}>🔴 High</option>
            <option value="medium" ${card.priority==='medium' ?'selected':''}>🟡 Medium</option>
            <option value="low"    ${card.priority==='low'    ?'selected':''}>🟢 Low</option>
          </select>
          <button class="btn btn-ghost btn-sm" id="ai-priority-btn" style="margin-top:6px;width:100%;justify-content:center">✨ AI suggest</button>
        </div>

        <!-- Due date -->
        <div>
          <div class="card-section-title">Due Date</div>
          <input type="date" id="cd-due-date" class="form-input" style="font-size:13px"
            value="${card.dueDate ? card.dueDate.slice(0,10) : ''}">
        </div>

        <!-- Members -->
        <div>
          <div class="card-section-title">Members</div>
          <div id="cd-members-list" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
            ${(card.members||[]).map(m => `
              <div style="display:flex;align-items:center;gap:5px">
                ${renderAvatar(m,'sm')}
                <span style="font-size:12px">${escapeHtml(m.firstName)}</span>
                <button class="btn-icon" style="width:16px;height:16px;font-size:10px" data-remove-member="${m.id}">✕</button>
              </div>`).join('')}
          </div>
          <div style="position:relative">
            <input id="cd-member-search" class="form-input" placeholder="Add member…" style="font-size:13px">
            <div id="cd-member-results" class="dropdown-menu hidden" style="width:100%;top:calc(100%+4px)"></div>
          </div>
        </div>

        <!-- Labels picker -->
        <div>
          <div class="card-section-title">Labels</div>
          <div id="cd-label-picker"></div>
        </div>

        <!-- Attachment upload -->
        <div>
          <div class="card-section-title">Attachments</div>
          <label class="sidebar-action-btn" style="cursor:pointer">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>
            Attach file
            <input type="file" id="cd-file-input" style="display:none" multiple>
          </label>
        </div>

        <!-- Delete card -->
        <button class="sidebar-action-btn" id="cd-delete-btn" style="color:var(--red);border-color:var(--red)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
          Delete card
        </button>
      </div>
    </div>`;

  bindCardDetailEvents(card, col, board, allLabels, onUpdate);
}

/* ── Bind events inside card detail ──────────────── */
function bindCardDetailEvents(card, col, board, allLabels, onUpdate) {
  const save = debounce(async (field, value) => {
    try { await Cards.update(card.id, { [field]: value }); onUpdate?.(); }
    catch { showToast('Save failed', 'error'); }
  }, 600);

  // Title
  qs('#cd-title')?.addEventListener('input', e => save('title', e.target.value.trim()));

  // Description
  const descEl = qs('#cd-desc');
  descEl?.addEventListener('input', e => save('description', e.target.value));

  // AI description
  qs('#ai-desc-btn')?.addEventListener('click', async () => {
    const btn = qs('#ai-desc-btn');
    btn.disabled = true; btn.textContent = '…';
    try {
      const desc = await AI.suggestDescription(card.title, col?.name, board?.name);
      if (descEl) { descEl.value = desc; save('description', desc); }
    } catch { showToast('AI failed', 'error'); }
    finally { btn.disabled = false; btn.textContent = '✨ AI suggest'; }
  });

  // Priority
  qs('#cd-priority')?.addEventListener('change', e => save('priority', e.target.value));

  qs('#ai-priority-btn')?.addEventListener('click', async () => {
    const btn = qs('#ai-priority-btn');
    btn.disabled = true; btn.textContent = '…';
    try {
      const p = await AI.suggestPriority(card.title, descEl?.value || '');
      const sel = qs('#cd-priority'); if (sel) sel.value = p;
      await Cards.update(card.id, { priority: p }); onUpdate?.();
      showToast(`Priority set to ${p}`, 'success');
    } catch { showToast('AI failed', 'error'); }
    finally { btn.disabled = false; btn.textContent = '✨ AI suggest'; }
  });

  // Due date
  qs('#cd-due-date')?.addEventListener('change', e => save('dueDate', e.target.value || null));

  // Comments
  initCommentForm(card.id, onUpdate);

  // AI reply
  qs('#ai-reply-btn')?.addEventListener('click', async () => {
    const btn = qs('#ai-reply-btn');
    const commentInput = qs('#cd-comment-input');
    const lastComment  = qs('#cd-comments .comment-text:last-child')?.textContent || '';
    if (!lastComment) { showToast('No comment to reply to', 'warning'); return; }
    btn.disabled = true; btn.textContent = '…';
    try {
      const reply = await AI.suggestReply(lastComment, card.title);
      if (commentInput) commentInput.value = reply;
    } catch { showToast('AI failed', 'error'); }
    finally { btn.disabled = false; btn.textContent = '✨ AI reply'; }
  });

  // Checklist
  qs('#add-checklist-btn')?.addEventListener('click', async () => {
    const title = prompt('Checklist title:', 'Checklist');
    if (!title?.trim()) return;
    try {
      const cl = await Checklists.create(card.id, title.trim());
      const container = qs('#cd-checklists');
      if (container) {
        const div = document.createElement('div');
        div.innerHTML = renderChecklist(cl);
        container.appendChild(div.firstElementChild);
        bindChecklistEvents(container);
      }
    } catch { showToast('Failed to create checklist', 'error'); }
  });
  bindChecklistEvents(qs('#cd-checklists'));

  // Member search
  initMemberSearch(card.id, onUpdate);

  // Remove members
  qs('#cd-members-list')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-remove-member]');
    if (!btn) return;
    const userId = btn.dataset.removeMember;
    try {
      await Cards.removeMember(card.id, userId);
      btn.closest('div')?.remove();
      onUpdate?.();
    } catch { showToast('Failed to remove member', 'error'); }
  });

  // Label picker
  renderLabelPicker(card, allLabels, onUpdate);

  // File upload
  qs('#cd-file-input')?.addEventListener('change', async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    const fd = new FormData();
    files.forEach(f => fd.append('files', f));
    try {
      const result = await Attachments.upload(card.id, fd);
      const container = qs('#cd-attachments');
      if (container) container.innerHTML += renderAttachments(result.attachments || []);
      showToast('File uploaded', 'success');
      onUpdate?.();
    } catch { showToast('Upload failed', 'error'); }
  });

  // Delete card
  qs('#cd-delete-btn')?.addEventListener('click', async () => {
    if (!confirm('Delete this card? This cannot be undone.')) return;
    try {
      await Cards.delete(card.id);
      qs('#card-detail-modal')?.classList.add('hidden');
      onUpdate?.();
      showToast('Card deleted', 'success');
    } catch { showToast('Failed to delete card', 'error'); }
  });
}

/* ── Checklists ───────────────────────────────────── */
function renderChecklists(checklists = []) {
  return checklists.map(renderChecklist).join('');
}

function renderChecklist(cl) {
  const items    = cl.items || [];
  const done     = items.filter(i => i.done).length;
  const total    = items.length;
  const pct      = total ? Math.round((done/total)*100) : 0;

  return `
    <div class="checklist-block" data-cl-id="${cl.id}" style="margin-bottom:20px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div style="font-size:13.5px;font-weight:700">${escapeHtml(cl.title)} <span style="font-size:11px;color:var(--text-3);font-weight:400">${done}/${total}</span></div>
        <button class="btn btn-ghost btn-sm delete-checklist-btn" data-cl-id="${cl.id}">Delete</button>
      </div>
      <div class="checklist-progress"><div class="checklist-progress-bar" style="width:${pct}%"></div></div>
      <div class="checklist-items">
        ${items.map(item => renderChecklistItem(item)).join('')}
      </div>
      <div style="display:flex;gap:6px;margin-top:8px">
        <input class="form-input add-item-input" placeholder="Add an item…" style="font-size:13px" data-cl-id="${cl.id}">
        <button class="btn btn-primary btn-sm add-item-btn" data-cl-id="${cl.id}">Add</button>
      </div>
    </div>`;
}

function renderChecklistItem(item) {
  return `
    <div class="checklist-item" data-item-id="${item.id}">
      <input type="checkbox" ${item.done ? 'checked' : ''} class="checklist-check" data-item-id="${item.id}">
      <input class="checklist-item-text ${item.done ? 'done' : ''}" value="${escapeHtml(item.text)}" data-item-id="${item.id}">
      <button class="btn-icon checklist-delete" data-item-id="${item.id}" style="width:22px;height:22px;font-size:11px">✕</button>
    </div>`;
}

function bindChecklistEvents(container) {
  if (!container) return;

  // Checkbox toggle
  container.querySelectorAll('.checklist-check').forEach(cb => {
    cb.addEventListener('change', async () => {
      const itemId = cb.dataset.itemId;
      const done   = cb.checked;
      try {
        await Checklists.updateItem(itemId, { done });
        cb.closest('.checklist-item')?.querySelector('.checklist-item-text')?.classList.toggle('done', done);
        updateChecklistProgress(cb.closest('.checklist-block'));
      } catch { showToast('Failed to update item', 'error'); }
    });
  });

  // Item text edit
  container.querySelectorAll('.checklist-item-text').forEach(input => {
    input.addEventListener('change', async () => {
      try { await Checklists.updateItem(input.dataset.itemId, { text: input.value.trim() }); }
      catch { showToast('Failed to update item', 'error'); }
    });
  });

  // Delete item
  container.querySelectorAll('.checklist-delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        await Checklists.deleteItem(btn.dataset.itemId);
        btn.closest('.checklist-item')?.remove();
        updateChecklistProgress(btn.closest('.checklist-block'));
      } catch { showToast('Failed to delete item', 'error'); }
    });
  });

  // Delete checklist
  container.querySelectorAll('.delete-checklist-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this checklist?')) return;
      try {
        await Checklists.delete(btn.dataset.clId);
        btn.closest('.checklist-block')?.remove();
      } catch { showToast('Failed to delete checklist', 'error'); }
    });
  });

  // Add item
  container.querySelectorAll('.add-item-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const clId  = btn.dataset.clId;
      const input = container.querySelector(`.add-item-input[data-cl-id="${clId}"]`);
      const text  = input?.value.trim();
      if (!text) return;
      try {
        const item = await Checklists.addItem(clId, text);
        const itemsEl = container.querySelector(`[data-cl-id="${clId}"] .checklist-items`);
        if (itemsEl) {
          const div = document.createElement('div');
          div.innerHTML = renderChecklistItem(item);
          itemsEl.appendChild(div.firstElementChild);
          bindChecklistEvents(container);
          updateChecklistProgress(container.querySelector(`[data-cl-id="${clId}"]`));
        }
        if (input) input.value = '';
      } catch { showToast('Failed to add item', 'error'); }
    });
  });

  // Add item on Enter
  container.querySelectorAll('.add-item-input').forEach(input => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') container.querySelector(`.add-item-btn[data-cl-id="${input.dataset.clId}"]`)?.click();
    });
  });
}

function updateChecklistProgress(block) {
  if (!block) return;
  const total = block.querySelectorAll('.checklist-check').length;
  const done  = block.querySelectorAll('.checklist-check:checked').length;
  const pct   = total ? Math.round((done/total)*100) : 0;
  const bar   = block.querySelector('.checklist-progress-bar');
  if (bar) bar.style.width = `${pct}%`;
  const countEl = block.querySelector('.checklist-block span');
  if (countEl) countEl.textContent = `${done}/${total}`;
}

/* ── Attachments ──────────────────────────────────── */
function renderAttachments(attachments = []) {
  if (!attachments.length) return '';
  return attachments.map(a => `
    <div class="attachment-item">
      <div class="attachment-thumb">${escapeHtml((a.filename||'').split('.').pop().toUpperCase().slice(0,4))}</div>
      <div style="flex:1">
        <div class="attachment-name">${escapeHtml(a.filename)}</div>
        <div class="attachment-meta">${escapeHtml(a.size||'')} · ${timeAgo(a.createdAt)}</div>
      </div>
      <a href="${escapeHtml(a.url)}" target="_blank" class="btn btn-secondary btn-sm">View</a>
    </div>`).join('');
}

/* ── Label picker in sidebar ──────────────────────── */
function renderLabelPicker(card, allLabels, onUpdate) {
  const container = qs('#cd-label-picker');
  if (!container) return;

  const activeIds = new Set((card.labels||[]).map(l => l.id));

  container.innerHTML = allLabels.map(l => `
    <div class="label-picker-item ${activeIds.has(l.id)?'selected':''}" data-label-id="${l.id}">
      <span class="label-picker-dot" style="background:${escapeHtml(l.color)}"></span>
      <span class="label-picker-name">${escapeHtml(l.name)}</span>
      <svg class="label-picker-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
    </div>`).join('');

  container.addEventListener('click', async (e) => {
    const item    = e.target.closest('.label-picker-item');
    if (!item) return;
    const labelId = item.dataset.labelId;
    const active  = item.classList.contains('selected');

    try {
      if (active) {
        await Cards.removeLabel(card.id, labelId);
        item.classList.remove('selected');
      } else {
        await Cards.addLabel(card.id, labelId);
        item.classList.add('selected');
      }
      onUpdate?.();
      // Refresh strip
      const strip = qs('#cd-labels-strip');
      if (strip) {
        const updated = await Cards.get(card.id);
        strip.innerHTML = renderLabels(updated.labels || [], allLabels);
      }
    } catch { showToast('Failed to update label', 'error'); }
  });
}

/* ── Member search ────────────────────────────────── */
function initMemberSearch(cardId, onUpdate) {
  const input   = qs('#cd-member-search');
  const results = qs('#cd-member-results');
  if (!input || !results) return;

  const { Users } = await import('./api.js').catch(() => ({ Users: null }));
  if (!Users) return;

  input.addEventListener('input', debounce(async () => {
    const q = input.value.trim();
    if (!q) { results.classList.add('hidden'); return; }
    try {
      const users = await Users.search(q);
      results.innerHTML = users.slice(0,6).map(u => `
        <button class="dropdown-item" data-user-id="${u.id}" data-first="${escapeHtml(u.firstName)}" data-last="${escapeHtml(u.lastName)}">
          ${renderAvatar(u,'sm')} ${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)}
        </button>`).join('');
      results.classList.remove('hidden');
    } catch { results.classList.add('hidden'); }
  }, 300));

  results.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-user-id]');
    if (!btn) return;
    const userId = btn.dataset.userId;
    try {
      await Cards.addMember(cardId, userId);
      results.classList.add('hidden');
      input.value = '';
      onUpdate?.();
      showToast('Member added', 'success');
    } catch { showToast('Failed to add member', 'error'); }
  });

  document.addEventListener('click', (e) => {
    if (!input.contains(e.target) && !results.contains(e.target)) results.classList.add('hidden');
  });
}
