/**
 * router.js — Lightweight client-side router
 */
import { isLoggedIn, loadCurrentUser } from './auth.js';
import { navigate } from './helpers.js';

const PROTECTED = ['/pages/home.html', '/pages/board.html', '/pages/card-detail.html',
                   '/pages/members.html', '/pages/profile.html', '/pages/notifications.html',
                   '/pages/admin.html'];
const GUEST_ONLY = ['/pages/login.html', '/pages/register.html'];

const routes = {};

export function registerRoute(path, handler) {
  routes[path] = handler;
}

export function currentPath() {
  return window.location.pathname;
}

export async function initRouter() {
  const path = currentPath();
  const isProtected = PROTECTED.some(p => path.endsWith(p));
  const isGuestOnly = GUEST_ONLY.some(p => path.endsWith(p));

  if (isProtected && !isLoggedIn()) {
    navigate('/pages/login.html');
    return;
  }
  if (isGuestOnly && isLoggedIn()) {
    navigate('/pages/home.html');
    return;
  }

  if (isProtected) {
    await loadCurrentUser().catch(() => navigate('/pages/login.html'));
  }

  // Run route handler if registered
  const handler = Object.entries(routes).find(([r]) => path.endsWith(r))?.[1];
  if (handler) await handler();
}
