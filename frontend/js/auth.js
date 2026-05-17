/**
 * auth.js — Authentication state management
 */
import { Auth as AuthAPI } from './api.js';
import { showToast, navigate } from './helpers.js';

let _currentUser = null;

/* ─────────────────────────────────────────────────── */
export function getCurrentUser() { return _currentUser; }
export function setCurrentUser(u) { _currentUser = u; }
export function isLoggedIn() { return !!localStorage.getItem('auth_token'); }

/* ─────────────────────────────────────────────────── */
export async function loadCurrentUser() {
  if (!isLoggedIn()) return null;
  try {
    const data = await AuthAPI.me();
    _currentUser = data.user || data;
    return _currentUser;
  } catch (e) {
    if (e.status === 401) logout(false);
    return null;
  }
}

/* ─────────────────────────────────────────────────── */
export async function loginUser(email, password) {
  const data = await AuthAPI.login(email, password);
  localStorage.setItem('auth_token', data.token || data.accessToken);
  _currentUser = data.user;
  return data.user;
}

/* ─────────────────────────────────────────────────── */
export async function registerUser(firstName, lastName, email, password) {
  const data = await AuthAPI.register(firstName, lastName, email, password);
  localStorage.setItem('auth_token', data.token || data.accessToken);
  _currentUser = data.user;
  return data.user;
}

/* ─────────────────────────────────────────────────── */
export function logout(redirect = true) {
  AuthAPI.logout().catch(() => {});
  localStorage.removeItem('auth_token');
  _currentUser = null;
  if (redirect) navigate('/pages/login.html');
}

/* ─────────────────────────────────────────────────── */
/** Call on every page load to guard protected pages. */
export async function requireAuth() {
  if (!isLoggedIn()) { navigate('/pages/login.html'); return null; }
  const user = await loadCurrentUser();
  if (!user) { navigate('/pages/login.html'); return null; }
  return user;
}

/** Call on auth pages (login/register) — redirect if already logged in. */
export async function requireGuest() {
  if (isLoggedIn()) {
    await loadCurrentUser().catch(() => {});
    navigate('/pages/home.html');
  }
}

/* ─────────────────────────────────────────────────── */
/** Wire up the login form. */
export function initLoginPage() {
  requireGuest();

  const form    = document.getElementById('login-form');
  const emailEl = document.getElementById('email');
  const passEl  = document.getElementById('password');
  const errEl   = document.getElementById('login-error');
  const btn     = document.getElementById('login-btn');
  const togglePass = document.getElementById('toggle-password');

  if (!form) return;

  togglePass?.addEventListener('click', () => {
    const isText = passEl.type === 'text';
    passEl.type  = isText ? 'password' : 'text';
    togglePass.querySelector('svg')?.classList.toggle('hidden');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Signing in…';

    try {
      await loginUser(emailEl.value.trim(), passEl.value);
      navigate('/pages/home.html');
    } catch (err) {
      errEl.textContent = err.message || 'Invalid email or password.';
      btn.disabled = false;
      btn.textContent = 'Sign in';
    }
  });
}

/* ─────────────────────────────────────────────────── */
/** Wire up the register form. */
export function initRegisterPage() {
  requireGuest();

  const form       = document.getElementById('register-form');
  const firstEl    = document.getElementById('firstName');
  const lastEl     = document.getElementById('lastName');
  const emailEl    = document.getElementById('email');
  const passEl     = document.getElementById('password');
  const confirmEl  = document.getElementById('confirmPassword');
  const errEl      = document.getElementById('register-error');
  const btn        = document.getElementById('register-btn');

  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';

    if (passEl.value !== confirmEl.value) {
      errEl.textContent = 'Passwords do not match.';
      return;
    }
    if (passEl.value.length < 8) {
      errEl.textContent = 'Password must be at least 8 characters.';
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Creating account…';

    try {
      await registerUser(firstEl.value.trim(), lastEl.value.trim(), emailEl.value.trim(), passEl.value);
      navigate('/pages/home.html');
    } catch (err) {
      errEl.textContent = err.message || 'Registration failed. Please try again.';
      btn.disabled = false;
      btn.textContent = 'Create account';
    }
  });
}
