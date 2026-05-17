/**
 * comments.js — Comment rendering and posting
 */
import { Comments as CommentsAPI, AI } from './api.js';
import { getCurrentUser } from './auth.js';
import { showToast, renderAvatar, escapeHtml, timeAgo, nl2br, qs } from './helpers.js';

/* ── Render list ──────────────────────────────────── */
export function renderComments(comments = []) {
  if (!comments.length) return `<p style="font-size:13px;color:var(--text-3);padding:4px 0">No comments yet.</p>`;
  return comments.map(renderComment).join('');
}

function renderComment(c) {
  const me = getCurrentUser();
  const isOwn = c.user?.id === me?.id;
  return `
    <div class="comment-item" data-comment-id="${c.id}">
      ${renderAvatar(c.user, 'sm')}
      <div class="comment-bubble">
        <div class="comment-meta">
          <span class="comment-author">${escapeHtml(c.user?.firstName)} ${escapeHtml(c.user?.lastName)}</span>
          <span class="comment-time">${timeAgo(c.createdAt)}</span>
        </div>
        <div class="comment-text" id="ct-${c.id}">${nl2br(c.text)}</div>
        <div class="comment-actions">
          ${isOwn ? `<button class="edit-comment-btn" data-comment-id="${c.id}">Edit</button>` : ''}
          ${isOwn ? `<button class="delete-comment-btn" data-comment-id="${c.id}">Delete</button>` : ''}
        </div>
      </div>
    </div>`;
}

/* ── Comment form ─────────────────────────────────── */
export function initCommentForm(cardId, onUpdate) {
  const input  = qs('#cd-comment-input');
  const submit = qs('#cd-comment-submit');
  const list   = qs('#cd-comments');
  if (!input || !submit || !list) return;

  // Auto-resize textarea
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  });

  // Submit
  submit.addEventListener('click', () => postComment(cardId, input, list, onUpdate));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) postComment(cardId, input, list, onUpdate);
  });

  // Bind edit/delete via delegation
  list.addEventListener('click', async (e) => {
    // Delete
    const delBtn = e.target.closest('.delete-comment-btn');
    if (delBtn) {
      if (!confirm('Delete this comment?')) return;
      const commentId = delBtn.dataset.commentId;
      try {
        await CommentsAPI.delete(commentId);
        list.querySelector(`[data-comment-id="${commentId}"]`)?.remove();
        onUpdate?.();
        showToast('Comment deleted', 'success');
      } catch { showToast('Failed to delete comment', 'error'); }
      return;
    }

    // Edit
    const editBtn = e.target.closest('.edit-comment-btn');
    if (editBtn) {
      const commentId = editBtn.dataset.commentId;
      const textEl    = document.getElementById(`ct-${commentId}`);
      if (!textEl) return;
      const currentText = textEl.innerText.trim();
      const editArea = document.createElement('textarea');
      editArea.className = 'comment-textarea';
      editArea.value = currentText;
      editArea.style.marginTop = '6px';
      textEl.replaceWith(editArea);
      editArea.focus();

      const saveEdit = async () => {
        const newText = editArea.value.trim();
        if (!newText) { editArea.replaceWith(textEl); return; }
        try {
          await CommentsAPI.update(commentId, newText);
          textEl.innerHTML = nl2br(newText);
          editArea.replaceWith(textEl);
          onUpdate?.();
        } catch { showToast('Failed to update comment', 'error'); editArea.replaceWith(textEl); }
      };

      editArea.addEventListener('blur', saveEdit);
      editArea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveEdit();
        if (e.key === 'Escape') editArea.replaceWith(textEl);
      });
    }
  });
}

async function postComment(cardId, input, list, onUpdate) {
  const text = input.value.trim();
  if (!text) return;

  const submit = qs('#cd-comment-submit');
  if (submit) { submit.disabled = true; submit.innerHTML = '<span class="spinner spinner-dark"></span>'; }

  try {
    const comment = await CommentsAPI.create(cardId, text);
    const div = document.createElement('div');
    div.innerHTML = renderComment(comment);
    // Remove "no comments" placeholder if present
    const placeholder = list.querySelector('p');
    if (placeholder) placeholder.remove();
    list.appendChild(div.firstElementChild);
    input.value = '';
    input.style.height = 'auto';
    onUpdate?.();
  } catch (e) {
    showToast(e.message || 'Failed to post comment', 'error');
  } finally {
    if (submit) { submit.disabled = false; submit.textContent = 'Post'; }
  }
}
