/**
 * api.js — Central API layer
 * All real HTTP calls to the backend REST API + Anthropic AI calls.
 */

const API_BASE = window.API_BASE || 'http://localhost:3000/api';
const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_MODEL   = 'claude-sonnet-4-20250514';

/* ── Helpers ─────────────────────────────────────── */

function getToken() {
  return localStorage.getItem('auth_token') || '';
}

function authHeaders(extra = {}) {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${getToken()}`,
    ...extra,
  };
}

async function request(method, path, body, options = {}) {
  const url = `${API_BASE}${path}`;
  const init = {
    method,
    headers: authHeaders(options.headers || {}),
  };
  if (body !== undefined) init.body = JSON.stringify(body);

  const res = await fetch(url, init);
  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data   = data;
    throw err;
  }
  return data;
}

const api = {
  get:    (path, opts)        => request('GET',    path, undefined, opts),
  post:   (path, body, opts)  => request('POST',   path, body,      opts),
  put:    (path, body, opts)  => request('PUT',    path, body,      opts),
  patch:  (path, body, opts)  => request('PATCH',  path, body,      opts),
  delete: (path, opts)        => request('DELETE', path, undefined, opts),
};

/* ── Auth ─────────────────────────────────────────── */
export const Auth = {
  login:    (email, password)       => api.post('/auth/login',    { email, password }),
  register: (firstName, lastName, email, password) =>
                                       api.post('/auth/register', { firstName, lastName, email, password }),
  logout:   ()                      => api.post('/auth/logout'),
  me:       ()                      => api.get('/auth/me'),
  refresh:  ()                      => api.post('/auth/refresh'),
  forgotPassword: (email)           => api.post('/auth/forgot-password', { email }),
  resetPassword:  (token, password) => api.post('/auth/reset-password',  { token, password }),
};

/* ── Boards ───────────────────────────────────────── */
export const Boards = {
  list:     ()                      => api.get('/boards'),
  get:      (id)                    => api.get(`/boards/${id}`),
  create:   (payload)               => api.post('/boards',        payload),
  update:   (id, payload)           => api.patch(`/boards/${id}`, payload),
  delete:   (id)                    => api.delete(`/boards/${id}`),
  members:  (id)                    => api.get(`/boards/${id}/members`),
  addMember:(id, userId, role)      => api.post(`/boards/${id}/members`, { userId, role }),
  removeMember:(id, userId)         => api.delete(`/boards/${id}/members/${userId}`),
  activity: (id)                    => api.get(`/boards/${id}/activity`),
};

/* ── Columns ──────────────────────────────────────── */
export const Columns = {
  list:   (boardId)                 => api.get(`/boards/${boardId}/columns`),
  create: (boardId, payload)        => api.post(`/boards/${boardId}/columns`,        payload),
  update: (boardId, colId, payload) => api.patch(`/boards/${boardId}/columns/${colId}`, payload),
  delete: (boardId, colId)          => api.delete(`/boards/${boardId}/columns/${colId}`),
  reorder:(boardId, order)          => api.post(`/boards/${boardId}/columns/reorder`, { order }),
};

/* ── Cards ────────────────────────────────────────── */
export const Cards = {
  list:       (colId)               => api.get(`/columns/${colId}/cards`),
  get:        (cardId)              => api.get(`/cards/${cardId}`),
  create:     (colId, payload)      => api.post(`/columns/${colId}/cards`,   payload),
  update:     (cardId, payload)     => api.patch(`/cards/${cardId}`,         payload),
  delete:     (cardId)              => api.delete(`/cards/${cardId}`),
  move:       (cardId, payload)     => api.post(`/cards/${cardId}/move`,     payload),
  reorder:    (colId, order)        => api.post(`/columns/${colId}/cards/reorder`, { order }),
  addMember:  (cardId, userId)      => api.post(`/cards/${cardId}/members`,  { userId }),
  removeMember:(cardId, userId)     => api.delete(`/cards/${cardId}/members/${userId}`),
  addLabel:   (cardId, labelId)     => api.post(`/cards/${cardId}/labels`,   { labelId }),
  removeLabel:(cardId, labelId)     => api.delete(`/cards/${cardId}/labels/${labelId}`),
  activity:   (cardId)              => api.get(`/cards/${cardId}/activity`),
};

/* ── Checklists ───────────────────────────────────── */
export const Checklists = {
  list:    (cardId)                           => api.get(`/cards/${cardId}/checklists`),
  create:  (cardId, title)                    => api.post(`/cards/${cardId}/checklists`, { title }),
  delete:  (checklistId)                      => api.delete(`/checklists/${checklistId}`),
  addItem: (checklistId, text)                => api.post(`/checklists/${checklistId}/items`, { text }),
  updateItem:(itemId, payload)                => api.patch(`/checklist-items/${itemId}`, payload),
  deleteItem:(itemId)                         => api.delete(`/checklist-items/${itemId}`),
};

/* ── Comments ─────────────────────────────────────── */
export const Comments = {
  list:   (cardId)                => api.get(`/cards/${cardId}/comments`),
  create: (cardId, text)          => api.post(`/cards/${cardId}/comments`, { text }),
  update: (commentId, text)       => api.patch(`/comments/${commentId}`,   { text }),
  delete: (commentId)             => api.delete(`/comments/${commentId}`),
};

/* ── Labels ───────────────────────────────────────── */
export const Labels = {
  list:   (boardId)               => api.get(`/boards/${boardId}/labels`),
  create: (boardId, payload)      => api.post(`/boards/${boardId}/labels`,       payload),
  update: (labelId, payload)      => api.patch(`/labels/${labelId}`,             payload),
  delete: (labelId)               => api.delete(`/labels/${labelId}`),
};

/* ── Members / Users ──────────────────────────────── */
export const Users = {
  list:         ()                => api.get('/users'),
  get:          (id)              => api.get(`/users/${id}`),
  update:       (id, payload)     => api.patch(`/users/${id}`,         payload),
  delete:       (id)              => api.delete(`/users/${id}`),
  updateRole:   (id, role)        => api.patch(`/users/${id}/role`,    { role }),
  search:       (q)               => api.get(`/users/search?q=${encodeURIComponent(q)}`),
  updateAvatar: (id, formData)    => fetch(`${API_BASE}/users/${id}/avatar`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${getToken()}` },
    body: formData,
  }).then(r => r.json()),
};

/* ── Notifications ────────────────────────────────── */
export const Notifications = {
  list:      ()           => api.get('/notifications'),
  markRead:  (id)         => api.patch(`/notifications/${id}/read`),
  markAllRead: ()         => api.post('/notifications/mark-all-read'),
  delete:    (id)         => api.delete(`/notifications/${id}`),
  settings:  ()           => api.get('/notifications/settings'),
  updateSettings:(payload)=> api.patch('/notifications/settings', payload),
};

/* ── Activity ─────────────────────────────────────── */
export const Activity = {
  board: (boardId, limit = 30) => api.get(`/boards/${boardId}/activity?limit=${limit}`),
  card:  (cardId,  limit = 30) => api.get(`/cards/${cardId}/activity?limit=${limit}`),
  user:  (userId,  limit = 30) => api.get(`/users/${userId}/activity?limit=${limit}`),
};

/* ── Attachments ──────────────────────────────────── */
export const Attachments = {
  list:   (cardId)    => api.get(`/cards/${cardId}/attachments`),
  upload: (cardId, formData) => fetch(`${API_BASE}/cards/${cardId}/attachments`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${getToken()}` },
    body: formData,
  }).then(r => r.json()),
  delete: (attachId)  => api.delete(`/attachments/${attachId}`),
};

/* ── Admin ────────────────────────────────────────── */
export const Admin = {
  stats:       ()              => api.get('/admin/stats'),
  users:       ()              => api.get('/admin/users'),
  boards:      ()              => api.get('/admin/boards'),
  deleteUser:  (id)            => api.delete(`/admin/users/${id}`),
  updateUser:  (id, payload)   => api.patch(`/admin/users/${id}`, payload),
  auditLog:    (limit = 50)    => api.get(`/admin/audit-log?limit=${limit}`),
  settings:    ()              => api.get('/admin/settings'),
  updateSettings:(payload)     => api.patch('/admin/settings', payload),
};

/* ── AI (Anthropic) ───────────────────────────────── */
export const AI = {
  /**
   * Generic call to Anthropic /v1/messages.
   * Returns the full Anthropic response object.
   */
  async call(messages, systemPrompt = '', maxTokens = 1000) {
    const body = {
      model: ANTHROPIC_MODEL,
      max_tokens: maxTokens,
      messages,
    };
    if (systemPrompt) body.system = systemPrompt;

    const res = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Anthropic API error ${res.status}`);
    }
    return res.json();
  },

  /** Extract first text block from Anthropic response */
  text(response) {
    return (response.content || [])
      .filter(b => b.type === 'text')
      .map(b => b.text)
      .join('\n');
  },

  /** Suggest a card description given title + column context */
  async suggestDescription(cardTitle, columnName, boardName) {
    const response = await AI.call([{
      role: 'user',
      content: `Write a clear, concise task description (2-3 sentences, plain text, no markdown) for a card titled "${cardTitle}" in the "${columnName}" column of the "${boardName}" project board. Focus on what needs to be done, acceptance criteria, or context.`,
    }], 'You are a helpful project management assistant. Keep responses brief and actionable.', 200);
    return AI.text(response);
  },

  /** Generate subtasks / checklist items for a card */
  async generateChecklist(cardTitle, cardDescription) {
    const prompt = `Card title: "${cardTitle}"\nDescription: "${cardDescription || 'No description'}"\n\nGenerate 4-6 actionable checklist items to complete this task. Return ONLY a JSON array of strings, e.g. ["Do X", "Do Y"]. No markdown, no explanation.`;
    const response = await AI.call([{ role: 'user', content: prompt }],
      'You are a project management assistant. Return only valid JSON arrays.', 400);
    const raw = AI.text(response).replace(/```json|```/g, '').trim();
    return JSON.parse(raw);
  },

  /** Summarize a board's recent activity into a brief status */
  async summarizeActivity(activityItems) {
    const text = activityItems.slice(0, 20).map(a => a.description).join('\n');
    const response = await AI.call([{
      role: 'user',
      content: `Summarize this team's recent board activity in 2-3 concise sentences highlighting key progress and any blockers:\n\n${text}`,
    }], 'You are a project management assistant. Be concise.', 250);
    return AI.text(response);
  },

  /** AI card search / natural language query */
  async searchCards(query, cards) {
    const cardSummaries = cards.map((c, i) => `${i}: ${c.title} (${c.columnName})`).join('\n');
    const prompt = `Cards:\n${cardSummaries}\n\nUser query: "${query}"\n\nReturn ONLY a JSON array of card indices (numbers) that best match the query, e.g. [0, 3, 7]. Max 10 results. No explanation.`;
    const response = await AI.call([{ role: 'user', content: prompt }],
      'You are a search assistant. Return only valid JSON arrays of integers.', 200);
    const raw = AI.text(response).replace(/```json|```/g, '').trim();
    try { return JSON.parse(raw); } catch { return []; }
  },

  /** Suggest a priority level for a card */
  async suggestPriority(cardTitle, cardDescription) {
    const response = await AI.call([{
      role: 'user',
      content: `Based on this task — title: "${cardTitle}", description: "${cardDescription || ''}" — suggest a priority level. Return ONLY one word: high, medium, or low.`,
    }], 'You are a project management assistant.', 10);
    const p = AI.text(response).trim().toLowerCase();
    return ['high','medium','low'].includes(p) ? p : 'medium';
  },

  /** Auto-generate labels for a card */
  async suggestLabels(cardTitle, existingLabels) {
    const labelNames = existingLabels.map(l => l.name).join(', ');
    const response = await AI.call([{
      role: 'user',
      content: `Available labels: ${labelNames}\nCard title: "${cardTitle}"\n\nReturn ONLY a JSON array of label names from the available list that fit this card, e.g. ["Bug","Frontend"]. Empty array if none match.`,
    }], 'You are a project management assistant. Return only valid JSON.', 150);
    const raw = AI.text(response).replace(/```json|```/g, '').trim();
    try { return JSON.parse(raw); } catch { return []; }
  },

  /** Generate a board description */
  async generateBoardDescription(boardName) {
    const response = await AI.call([{
      role: 'user',
      content: `Write a short, professional project board description (1-2 sentences) for a board named "${boardName}". Plain text only.`,
    }], 'You are a project management assistant.', 100);
    return AI.text(response);
  },

  /** Generate a comment reply suggestion */
  async suggestReply(commentText, cardTitle) {
    const response = await AI.call([{
      role: 'user',
      content: `In the context of a task card titled "${cardTitle}", someone wrote:\n"${commentText}"\n\nWrite a brief, professional reply (1-2 sentences). Plain text only.`,
    }], 'You are a helpful project team member. Keep responses concise and professional.', 120);
    return AI.text(response);
  },
};

export default api;
