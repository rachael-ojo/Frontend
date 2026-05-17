/**
 * socket.js — WebSocket real-time connection
 * Connects to ws://localhost:3000/ws?boardId=X&token=Y
 */

let _socket    = null;
let _boardId   = null;
let _handler   = null;
let _reconnect = null;
let _retries   = 0;
const MAX_RETRIES = 6;
const WS_BASE  = (window.WS_BASE || 'ws://localhost:3000/ws');

export function initSocket(boardId, onEvent) {
  _boardId = boardId;
  _handler = onEvent;
  connect();
}

export function destroySocket() {
  clearTimeout(_reconnect);
  if (_socket) { _socket.onclose = null; _socket.close(); _socket = null; }
}

function connect() {
  const token = localStorage.getItem('auth_token') || '';
  const url   = `${WS_BASE}?boardId=${encodeURIComponent(_boardId)}&token=${encodeURIComponent(token)}`;

  try {
    _socket = new WebSocket(url);
  } catch {
    scheduleReconnect();
    return;
  }

  _socket.onopen = () => {
    _retries = 0;
    console.debug('[socket] connected to board', _boardId);
    // Send ping every 25s to keep alive
    _socket._pingInterval = setInterval(() => {
      if (_socket?.readyState === WebSocket.OPEN) _socket.send(JSON.stringify({ type: 'ping' }));
    }, 25000);
  };

  _socket.onmessage = (e) => {
    try {
      const event = JSON.parse(e.data);
      if (event.type === 'pong') return;
      _handler?.(event);
    } catch {}
  };

  _socket.onclose = (e) => {
    clearInterval(_socket._pingInterval);
    if (e.code !== 1000) scheduleReconnect();
  };

  _socket.onerror = () => {
    _socket?.close();
  };
}

function scheduleReconnect() {
  if (_retries >= MAX_RETRIES) return;
  _retries++;
  const delay = Math.min(1000 * Math.pow(2, _retries), 30000);
  console.debug(`[socket] reconnecting in ${delay}ms (attempt ${_retries})`);
  _reconnect = setTimeout(connect, delay);
}

/** Send a message to the server (e.g. typing indicator) */
export function socketSend(payload) {
  if (_socket?.readyState === WebSocket.OPEN) {
    _socket.send(JSON.stringify(payload));
  }
}
