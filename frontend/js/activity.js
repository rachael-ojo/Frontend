/**
 * activity.js — Activity feed rendering
 */
import { renderAvatar, escapeHtml, timeAgo } from './helpers.js';

/* ── Render a list of activity entries ───────────── */
export function renderActivityFeed(items = []) {
  if (!items.length) return `<p style="font-size:13px;color:var(--text-3);padding:4px 0">No activity yet.</p>`;
  return `<div class="activity-timeline">${items.map(renderActivityEntry).join('')}</div>`;
}

function renderActivityEntry(item) {
  return `
    <div class="activity-entry">
      ${renderAvatar(item.user, 'sm')}
      <div class="activity-body">
        <div class="activity-desc">
          <strong>${escapeHtml(item.user?.firstName||'Unknown')}</strong>
          ${escapeHtml(item.description || '')}
          ${item.cardTitle ? `<a href="#" style="color:var(--blue);font-weight:600">${escapeHtml(item.cardTitle)}</a>` : ''}
        </div>
        <div class="activity-ts">${timeAgo(item.createdAt)}</div>
      </div>
    </div>`;
}
