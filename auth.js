const core = window.OwareAuthCore;
const url = document.querySelector('meta[name="oware-supabase-url"]')?.content.trim() || '';
const publicKey = document.querySelector('meta[name="oware-supabase-publishable-key"]')?.content.trim() || '';
const status = document.getElementById('account-status');
const profilePanel = document.getElementById('account-profile');
const avatar = document.getElementById('account-avatar');
const avatarFallback = document.getElementById('account-avatar-fallback');
const profileName = document.getElementById('account-name');
const profileEmail = document.getElementById('account-email');
const menuLabel = document.querySelector('.account-menu-label');
const views = {
  choices: document.getElementById('account-choice-view'),
  create: document.getElementById('create-account-form'),
  signin: document.getElementById('signin-form'),
  recovery: document.getElementById('recovery-form'),
  guestUpgrade: document.getElementById('guest-upgrade-view'),
  newPassword: document.getElementById('new-password-form'),
  signedIn: document.getElementById('account-signed-in-view')
};
const signInButton = document.getElementById('google-signin');
const signOutButton = document.getElementById('account-signout');
const supabaseMeta = { url, key: publicKey };
const localGuestKey = 'oware.guest-mode.v1';
const guestUpgradeKey = 'oware.guest-upgrade.v1';
let supabase = null;
let currentUser = null;
let localGuest = false;
let authUnavailable = false;
let recoveryMode = false;

function setStatus(message, kind = 'info') {
  status.textContent = message;
  status.dataset.kind = kind;
}

function setView(name) {
  for (const [key, element] of Object.entries(views)) element.hidden = key !== name;
}

function clearPasswordFields() {
  for (const id of ['create-password', 'create-password-confirm', 'signin-password', 'guest-password', 'guest-password-confirm', 'new-password', 'new-password-confirm']) {
    const field = document.getElementById(id);
    if (field) field.value = '';
  }
}

function safeValue(input) { return typeof input === 'string' ? input.trim() : ''; }

function currentRedirect() { return `${location.origin}${location.pathname}`; }

async function profileFor(user) {
  const result = core.getProfile(user);
  if (!supabase || !user) return result;
  try {
    const { data } = await supabase.from('profiles').select('username,display_name,is_public').eq('id', user.id).maybeSingle();
    if (data) {
      result.username = data.username || '';
      result.name = data.display_name || data.username || result.name;
      result.isPublic = data.is_public;
    }
  } catch (_) { /* Profile display is optional; auth and local play remain available. */ }
  return result;
}

async function renderUser(user) {
  currentUser = user || null;
  if (!user) {
    profilePanel.hidden = true;
    document.getElementById('account-signed-in-view').hidden = true;
    menuLabel.textContent = localGuest ? 'Guest' : 'Sign in';
    menuLabel.removeAttribute('title');
    if (!localGuest) setView('choices');
    return;
  }

  const profile = await profileFor(user);
  const isAnonymous = user.is_anonymous === true;
  localGuest = isAnonymous;
  try {
    if (localGuest) localStorage.setItem(localGuestKey, 'true');
    else localStorage.removeItem(localGuestKey);
  } catch (_) { /* Session state still works when browser storage is restricted. */ }
  const upgradePending = getGuestUpgradeState(user.id);
  const needsUpgradePassword = Boolean(upgradePending && user.email_confirmed_at && user.email);
  profilePanel.hidden = false;
  profileName.textContent = isAnonymous ? `${profile.name} · Guest` : profile.name;
  profileEmail.textContent = user.email || (isAnonymous ? 'Temporary guest session' : 'Account');
  avatar.hidden = !profile.avatar;
  avatarFallback.hidden = Boolean(profile.avatar);
  if (profile.avatar) avatar.src = profile.avatar;
  else avatar.removeAttribute('src');
  menuLabel.textContent = isAnonymous ? 'Guest' : profile.name;
  menuLabel.title = user.email || 'Guest session';
  document.getElementById('account-kind-label').textContent = isAnonymous ? 'GUEST SESSION' : 'YOUR OWARE IDENTITY';
  document.getElementById('show-guest-upgrade').hidden = !isAnonymous;
  signOutButton.hidden = isAnonymous;

  if (recoveryMode) {
    setView('newPassword');
  } else if (upgradePending && !user.email_confirmed_at) {
    setView('guestUpgrade');
    document.getElementById('guest-email-form').hidden = true;
    document.getElementById('guest-password-form').hidden = true;
    document.getElementById('guest-google-link').hidden = true;
    setStatus('Email verification is still pending. Confirm the link sent to your address to continue upgrading.', 'success');
  } else if (needsUpgradePassword) {
    setView('guestUpgrade');
    document.getElementById('guest-email-form').hidden = true;
    document.getElementById('guest-password-form').hidden = false;
    document.getElementById('guest-google-link').hidden = true;
    setStatus('Your email is verified. Set a password to finish protecting this guest identity.', 'success');
  } else {
    setView('signedIn');
    setStatus(isAnonymous
      ? 'You are playing as a guest. Your progress remains on this device; upgrading will not sync it.'
      : 'You are signed in. Your local records remain on this device and are not synced.', 'success');
  }
}

function getGuestUpgradeState(userId) {
  try {
    const value = JSON.parse(localStorage.getItem(guestUpgradeKey) || 'null');
    return value?.userId === userId ? value : null;
  }
  catch (_) { return null; }
}

function setGuestUpgradeState(state) {
  try {
    if (state) localStorage.setItem(guestUpgradeKey, JSON.stringify(state));
    else localStorage.removeItem(guestUpgradeKey);
  } catch (_) { /* The current upgrade flow can still continue within this page. */ }
}

function showAuthError(error, fallback = 'Authentication could not be completed. Please try again.') {
  const message = core.authErrorMessage(error);
  setStatus(message || fallback, 'error');
}

function getOAuthFailure() {
  const params = new URLSearchParams(location.search);
  const error = params.get('error') || params.get('error_description');
  if (!error) return false;
  setStatus(core.authErrorMessage(null, location.search), 'error');
  params.delete('error');
  params.delete('error_description');
  params.delete('error_code');
  const query = params.toString();
  history.replaceState(history.state, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
  return true;
}

function renderRecoveryLink(event) {
  if (event === 'PASSWORD_RECOVERY') {
    recoveryMode = true;
    setView('newPassword');
    setStatus('Choose a new password for your OWARE account.');
  }
}

function restoreLocalGuestFlag() {
  try { localGuest = localStorage.getItem(localGuestKey) === 'true'; }
  catch (_) { localGuest = false; }
}

restoreLocalGuestFlag();
getOAuthFailure();

if (!core.isConfigured(supabaseMeta.url, supabaseMeta.key)) {
  authUnavailable = true;
  signInButton.disabled = true;
  signInButton.title = 'Set the public Supabase URL and publishable key to enable sign-in.';
  if (status.dataset.kind !== 'error') setStatus('Accounts need Supabase configuration. Guest play and local progress are available without it.');
} else {
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.120.0');
    supabase = createClient(url, publicKey, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    supabase.auth.onAuthStateChange((event, session) => {
      renderRecoveryLink(event);
      // Supabase recommends keeping async work out of this callback.
      setTimeout(() => { void renderUser(session?.user || null); }, 0);
    });
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session?.user) await renderUser(data.session.user);
    else if (status.dataset.kind !== 'error') setStatus('Create an account, sign in, or continue as a guest.');
  } catch (error) {
    authUnavailable = true;
    supabase = null;
    signInButton.disabled = true;
    signInButton.title = 'Authentication could not be loaded. Guest play remains available.';
    showAuthError(error);
  }
}

document.getElementById('show-create-account').addEventListener('click', () => {
  if (currentUser?.is_anonymous) {
    setView('guestUpgrade');
    document.getElementById('guest-email-form').hidden = false;
    document.getElementById('guest-password-form').hidden = true;
    document.getElementById('guest-google-link').hidden = false;
    setStatus('Add an email and username. After verifying your email, you’ll set a password.');
  } else {
    setView('create');
    setStatus('Choose a unique username and verify your email to create your account.');
  }
});
document.getElementById('show-signin').addEventListener('click', () => { setView('signin'); setStatus('Sign in with your username or email and password.'); });
document.querySelectorAll('[data-account-view]').forEach((button) => button.addEventListener('click', () => {
  const view = button.dataset.accountView;
  setView(view === 'choices' ? 'choices' : view);
  if (view === 'choices') setStatus('Create an account, sign in, or continue as a guest.');
}));
document.getElementById('show-guest-upgrade').addEventListener('click', () => {
  setView('guestUpgrade');
  document.getElementById('guest-email-form').hidden = false;
  document.getElementById('guest-password-form').hidden = true;
  document.getElementById('guest-google-link').hidden = false;
  setStatus('Upgrade this guest identity while keeping your local progress in this browser.');
});
document.getElementById('show-recovery').addEventListener('click', () => {
  const identifier = document.getElementById('signin-identifier').value.trim();
  document.getElementById('recovery-identifier').value = identifier;
  setView('recovery');
  setStatus('Enter the username or email for your account.');
});

async function usernameAvailable(username, ownUserId = null) {
  const { data, error } = await supabase.from('profiles').select('id').eq('username', username).maybeSingle();
  if (error) throw error;
  return !data || data.id === ownUserId;
}

async function checkUsername(username, ownUserId = null) {
  const validation = core.validateUsername(username);
  if (!validation.ok) throw new Error(validation.message);
  if (!(await usernameAvailable(validation.value, ownUserId))) throw new Error('That username is already in use. Choose another one.');
  return validation.value;
}

function validatePasswordPair(password, confirmation) {
  const result = core.validatePasswordPair(password, confirmation);
  if (!result.ok) throw new Error(result.message);
}

document.getElementById('create-account-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) return setStatus('Account setup is unavailable. You can still play locally as a guest.', 'error');
  const usernameInput = document.getElementById('create-username').value;
  const email = safeValue(document.getElementById('create-email').value).toLowerCase();
  const password = document.getElementById('create-password').value;
  const confirmation = document.getElementById('create-password-confirm').value;
  try {
    validatePasswordPair(password, confirmation);
    const username = await checkUsername(usernameInput);
    setStatus('Creating your account and sending the verification email…');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: currentRedirect(), data: { username, display_name: username } }
    });
    if (error) throw error;
    if (data.session && !data.user?.email_confirmed_at) {
      await supabase.auth.signOut();
      throw new Error('Email verification must be enabled in Supabase Auth.');
    }
    clearPasswordFields();
    setView('choices');
    setStatus(data.session
      ? 'Your account is ready. Your local game records stay on this device.'
      : `Check ${email} for the verification link. Your account will be ready after verification.`, 'success');
  } catch (error) { showAuthError(error); }
});

document.getElementById('signin-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) return setStatus('Account sign-in is unavailable. Guest play remains available.', 'error');
  const identifier = safeValue(document.getElementById('signin-identifier').value);
  const password = document.getElementById('signin-password').value;
  try {
    setStatus('Signing in securely…');
    if (identifier.includes('@')) {
      const { error } = await supabase.auth.signInWithPassword({ email: identifier.toLowerCase(), password });
      if (error) throw error;
    } else {
      const username = core.validateUsername(identifier);
      if (!username.ok) throw new Error('Enter a valid username or email address.');
      const { data, error } = await supabase.functions.invoke('username-auth', { body: { action: 'sign-in', username: username.value, password } });
      if (error) throw error;
      if (!data?.access_token || !data?.refresh_token) throw new Error('Sign-in could not be completed. Check your details and try again.');
      const { error: sessionError } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (sessionError) throw sessionError;
    }
    clearPasswordFields();
  } catch (error) { showAuthError(error); }
});

document.getElementById('guest-email-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase || !currentUser?.is_anonymous) return setStatus('Your guest session is unavailable. Your local game data remains in this browser.', 'error');
  const email = safeValue(document.getElementById('guest-email').value).toLowerCase();
  try {
    const username = await checkUsername(document.getElementById('guest-username').value, currentUser.id);
    const { error: profileError } = await supabase.from('profiles').update({ username, display_name: username }).eq('id', currentUser.id);
    if (profileError) throw profileError;
    const { error } = await supabase.auth.updateUser({ email, data: { username, display_name: username } }, { emailRedirectTo: currentRedirect() });
    if (error) throw error;
    setGuestUpgradeState({ userId: currentUser.id, stage: 'verify-email' });
    document.getElementById('guest-email-form').hidden = true;
    setStatus(`Check ${email} and confirm the address. Return here to set your password. Your local progress stays on this device.`, 'success');
  } catch (error) { showAuthError(error); }
});

document.getElementById('guest-password-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase || !currentUser) return setStatus('Sign in again to finish upgrading this guest account.', 'error');
  const password = document.getElementById('guest-password').value;
  const confirmation = document.getElementById('guest-password-confirm').value;
  try {
    validatePasswordPair(password, confirmation);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    clearPasswordFields();
    setGuestUpgradeState(null);
    localGuest = false;
    try { localStorage.removeItem(localGuestKey); } catch (_) { /* Local game records remain untouched. */ }
    setStatus('Your OWARE account is ready. Your local progress remains in this browser.', 'success');
  } catch (error) { showAuthError(error); }
});

async function beginRecovery(identifier) {
  if (!supabase) throw new Error('Password recovery needs Supabase configuration.');
  const trimmed = safeValue(identifier);
  if (trimmed.includes('@')) {
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed.toLowerCase(), { redirectTo: currentRedirect() });
    if (error) throw error;
  } else {
    const username = core.validateUsername(trimmed);
    if (!username.ok) throw new Error('Enter a valid username or email address.');
    const { error } = await supabase.functions.invoke('username-auth', { body: { action: 'recover', username: username.value, redirectTo: currentRedirect() } });
    if (error) throw error;
  }
}

document.getElementById('recovery-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await beginRecovery(document.getElementById('recovery-identifier').value);
    setStatus('If those details match an account, a recovery email will be sent to its address.', 'success');
  } catch (error) { showAuthError(error); }
});

document.getElementById('new-password-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) return setStatus('Password recovery is unavailable. Please try again later.', 'error');
  const password = document.getElementById('new-password').value;
  const confirmation = document.getElementById('new-password-confirm').value;
  try {
    validatePasswordPair(password, confirmation);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    clearPasswordFields();
    setView('signedIn');
    setStatus('Your password has been updated.', 'success');
    recoveryMode = false;
  } catch (error) { showAuthError(error); }
});

async function startGoogleAuth() {
  if (!supabase) return setStatus('Google sign-in is unavailable. Guest play remains available.', 'error');
  signInButton.disabled = true;
  setStatus('Connecting securely to Google…');
  try {
    const { error } = currentUser?.is_anonymous
      ? await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo: currentRedirect() } })
      : await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: currentRedirect() } });
    if (error) throw error;
  } catch (error) {
    signInButton.disabled = false;
    showAuthError(error);
  }
}
signInButton.addEventListener('click', startGoogleAuth);
document.getElementById('guest-google-link').addEventListener('click', startGoogleAuth);

const guestDialog = document.getElementById('guest-warning-dialog');
const guestCheckbox = document.getElementById('guest-warning-checkbox');
const guestContinue = document.getElementById('guest-warning-continue');
document.getElementById('show-guest-warning').addEventListener('click', () => {
  guestCheckbox.checked = false;
  guestContinue.disabled = true;
  if (typeof guestDialog.showModal === 'function') guestDialog.showModal();
  else setStatus('This browser cannot securely show the guest warning. Please use a modern browser.', 'error');
});
guestCheckbox.addEventListener('change', () => { guestContinue.disabled = !guestCheckbox.checked; });
document.getElementById('guest-warning-cancel').addEventListener('click', () => guestDialog.close());
guestContinue.addEventListener('click', async () => {
  if (!guestCheckbox.checked) return;
  guestDialog.close();
  guestContinue.disabled = true;
  if (currentUser && !currentUser.is_anonymous) {
    setStatus('You are already signed in to a permanent account.', 'success');
    return;
  }
  if (supabase && !currentUser) {
    try {
      setStatus('Starting your guest session…');
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
      if (data.user) {
        localGuest = true;
        const { error: privacyError } = await supabase.from('profiles').update({ is_public: false }).eq('id', data.user.id);
        if (privacyError) console.warn('Guest profile privacy preference could not be saved.');
      }
    } catch (error) {
      showAuthError(error);
      setStatus('Guest sign-in could not connect. You can still play locally without an account.', 'error');
      localGuest = true;
    }
  } else if (authUnavailable) {
    localGuest = true;
    setStatus('You are playing as a local guest. Progress is saved by this browser where storage is available.', 'success');
  }
  if (currentUser?.is_anonymous) localGuest = true;
  try { localStorage.setItem(localGuestKey, localGuest ? 'true' : 'false'); } catch (_) { /* Gameplay storage independently handles browser storage failure. */ }
  menuLabel.textContent = 'Guest';
  menuLabel.removeAttribute('title');
  document.getElementById('account-back').click();
});
guestDialog.addEventListener('close', () => {
  guestCheckbox.checked = false;
  guestContinue.disabled = true;
});

signOutButton.addEventListener('click', async () => {
  if (!supabase || !currentUser || currentUser.is_anonymous) return;
  signOutButton.disabled = true;
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setGuestUpgradeState(null);
    setStatus('You have signed out. Local play and records remain available.', 'success');
  } catch (error) { showAuthError(error); }
  finally { signOutButton.disabled = false; }
});
