/**
 * labels.js — Label rendering helpers
 */
import { Labels as LabelsAPI } from './api.js';
import { showToast, escapeHtml, contrastColor } from './helpers.js';

/* ── Render label pills ───────────────────────────── */
export function renderLabels(cardLabels = [], allLabels = []) {
  return cardLabels.map(l => {
    const label = allLabels.find(al => al.id === l.id) || l;
    const bg    = label.color || '#94A3B8';
    const fg    = contrastColor(bg);
    return `<span class="label-pill" style="background:${escapeHtml(bg)};color:${escapeHtml(fg)}">${escapeHtml(label.name)}</span>`;
  }).join('');
}

/* ── Label manager (board settings) ──────────────── */
export async function initLabelManager(boardId, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const render = async () => {
    const labels = await LabelsAPI.list(boardId).catch(() => []);
    container.innerHTML = labels.map(l => `
      <div class="label-picker-item" style="justify-content:space-between" data-label-id="${l.id}">
        <div style="display:flex;align-items:center;gap:10px">
          <span class="label-picker-dot" style="background:${escapeHtml(l.color)};width:48px;height:18px;border-radius:4px"></span>
          <span class="label-picker-name">${escapeHtml(l.name)}</span>
        </div>
        <div style="display:flex;gap:4px">
          <button class="btn btn-ghost btn-sm edit-label-btn" data-label-id="${l.id}" data-name="${escapeHtml(l.name)}" data-color="${escapeHtml(l.color)}">Edit</button>
          <button class="btn btn-danger btn-sm delete-label-btn" data-label-id="${l.id}">✕</button>
        </div>
      </div>`).join('') +
      `<button class="btn btn-secondary btn-sm" id="add-label-btn" style="margin-top:8px">+ Add label</button>`;

    // Bind edit
    container.querySelectorAll('.edit-label-btn').forEach(btn => {
      btn.addEventListener('click', () => showLabelForm(boardId, { id: btn.dataset.labelId, name: btn.dataset.name, color: btn.dataset.color }, render));
    });
    // Bind delete
    container.querySelectorAll('.delete-label-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this label?')) return;
        try { await LabelsAPI.delete(btn.dataset.labelId); render(); showToast('Label deleted','success'); }
        catch { showToast('Failed to delete label', 'error'); }
      });
    });
    // Add
    document.getElementById('add-label-btn')?.addEventListener('click', () => showLabelForm(boardId, null, render));
  };

  await render();
}

const PRESET_COLORS = ['#EF4444','#F59E0B','#10B981','#3B82F6','#8B5CF6','#EC4899','#64748B','#06B6D4','#84CC16','#F97316'];

function showLabelForm(boardId, existing, onSave) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width:380px">
      <div class="modal-header"><h3>${existing ? 'Edit label' : 'New label'}</h3><button class="btn-icon close-label-modal">✕</button></div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="form-group">
          <label class="form-label">Name</label>
          <input class="form-input" id="lf-name" value="${escapeHtml(existing?.name||'')}" placeholder="Label name">
        </div>
        <div class="form-group">
          <label class="form-label">Color</label>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${PRESET_COLORS.map(c => `<button class="color-swatch ${c===(existing?.color||'') ?'selected':''}" data-color="${c}" style="background:${c}"></button>`).join('')}
          </div>
          <input id="lf-color" type="color" value="${existing?.color||'#3B82F6'}" style="margin-top:8px;width:100%;height:36px;border:none;cursor:pointer;border-radius:6px">
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary close-label-modal">Cancel</button>
        <button class="btn btn-primary" id="lf-save">${existing ? 'Save' : 'Create'}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  let selectedColor = existing?.color || '#3B82F6';
  const colorInput  = overlay.querySelector('#lf-color');

  overlay.querySelectorAll('.color-swatch').forEach(sw => {
    sw.addEventListener('click', () => {
      overlay.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      sw.classList.add('selected');
      selectedColor = sw.dataset.color;
      if (colorInput) colorInput.value = selectedColor;
    });
  });
  colorInput?.addEventListener('input', () => { selectedColor = colorInput.value; });

  overlay.querySelectorAll('.close-label-modal').forEach(b => b.addEventListener('click', () => overlay.remove()));
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

  overlay.querySelector('#lf-save')?.addEventListener('click', async () => {
    const name = overlay.querySelector('#lf-name')?.value.trim();
    if (!name) { showToast('Enter a label name', 'warning'); return; }
    try {
      if (existing) await LabelsAPI.update(existing.id, { name, color: selectedColor });
      else          await LabelsAPI.create(boardId, { name, color: selectedColor });
      overlay.remove();
      onSave?.();
      showToast(existing ? 'Label updated' : 'Label created', 'success');
    } catch { showToast('Failed to save label', 'error'); }
  });
}
