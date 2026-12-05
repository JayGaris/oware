(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.OwareAuthCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function hasPublicKeyRole(key) {
    if (typeof key !== 'string' || !key) return false;
    if (key.startsWith('sb_publishable_')) return true;
    if (key.startsWith('sb_secret_')) return false;
    const segments = key.split('.');
    if (segments.length !== 3) return false;
    try {
      const payload = JSON.parse(atob(segments[1].replace(/-/g, '+').replace(/_/g, '/')));
      return payload.role === 'anon';
    } catch (_) { return false; }
  }

  function isConfigured(url, key) {
    if (typeof url !== 'string' || !url.trim() || /your-|placeholder|example\.supabase/i.test(url)) return false;
    try {
      const parsed = new URL(url);
      const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      return (parsed.protocol === 'https:' || (local && parsed.protocol === 'http:')) && hasPublicKeyRole(key);
    } catch (_) { return false; }
  }

  function getProfile(user) {
    if (!user || typeof user !== 'object') return null;
    const metadata = user.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata : {};
    const email = typeof user.email === 'string' ? user.email : '';
    const name = [metadata.full_name, metadata.name, metadata.given_name, email.split('@')[0]].find((value) => typeof value === 'string' && value.trim()) || 'Oware player';
    let avatar = typeof metadata.avatar_url === 'string' ? metadata.avatar_url : (typeof metadata.picture === 'string' ? metadata.picture : '');
    try { if (new URL(avatar).protocol !== 'https:') avatar = ''; } catch (_) { avatar = ''; }
    return { name: name.trim().slice(0, 100), email: email.slice(0, 254), avatar };
  }

  function validateUsername(value) {
    const username = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return /^[a-z0-9_]{3,20}$/.test(username)
      ? { ok: true, value: username }
      : { ok: false, message: 'Username must be 3–20 characters using letters, numbers or underscores.' };
  }

  function validatePasswordPair(password, confirmation) {
    if (typeof password !== 'string' || password.length < 8) return { ok: false, message: 'Choose a password with at least 8 characters.' };
    if (password !== confirmation) return { ok: false, message: 'The passwords do not match.' };
    return { ok: true };
  }

  function authErrorMessage(error, query = '') {
    const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
    const oauthError = (params.get('error_description') || params.get('error') || '').toLowerCase();
    if (oauthError.includes('access_denied') || oauthError.includes('cancel')) return 'Google sign-in was cancelled. You can continue playing locally.';
    const message = String(error && (error.message || error) || oauthError || '').toLowerCase();
    if (message.includes('username is already in use')) return 'That username is already in use. Choose another one.';
    if (message.includes('username must be')) return 'Username must be 3–20 characters using letters, numbers or underscores.';
    if (message.includes('passwords do not match')) return 'The passwords do not match.';
    if (message.includes('password with at least 8')) return 'Choose a password with at least 8 characters.';
    if (message.includes('valid username or email')) return 'Enter a valid username or email address.';
    if (message.includes('email verification must be enabled')) return 'Email verification is not enabled in the Supabase Auth settings yet.';
    if (message.includes('database error saving new user')) return 'Account creation failed. The username may be taken; choose another one or try again.';
    if (message.includes('provider is not enabled') || message.includes('unsupported provider')) return 'Google sign-in is not enabled in the Supabase project yet.';
    if (message.includes('network') || message.includes('fetch')) return 'Authentication is temporarily unavailable. Your local game is still ready.';
    if (message.includes('redirect') || message.includes('url configuration')) return 'The sign-in return URL is not allowed in Supabase Auth settings.';
    if (message.includes('invalid login credentials') || message.includes('invalid email or password')) return 'Those sign-in details could not be verified. Check them and try again.';
    return 'Authentication could not be completed. Check your details and try again.';
  }

  return Object.freeze({ isConfigured, getProfile, validateUsername, validatePasswordPair, authErrorMessage });
});
