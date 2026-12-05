import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';

const genericSignInFailure = 'Those sign-in details could not be verified. Check them and try again.';
const recoveryMessage = 'If those details match an account, a recovery email will be sent to its address.';

function getOrigins(): Set<string> {
  const configured = Deno.env.get('OWARE_ALLOWED_ORIGINS') || 'http://localhost:8000,http://127.0.0.1:8000';
  return new Set(configured.split(',').map((value) => {
    try { return new URL(value.trim()).origin; } catch (_) { return ''; }
  }).filter(Boolean));
}

function jsonResponse(body: Record<string, unknown>, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Vary': 'Origin',
      'Cache-Control': 'no-store'
    }
  });
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function getClientIp(request: Request): string {
  // Supabase's edge gateway supplies these headers. Never accept an IP from the JSON body.
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function allowedRedirect(value: unknown, origins: Set<string>, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  try {
    const parsed = new URL(value);
    return origins.has(parsed.origin) ? `${parsed.origin}${parsed.pathname}${parsed.search}${parsed.hash}` : fallback;
  } catch (_) { return fallback; }
}

Deno.serve(async (request: Request) => {
  const origins = getOrigins();
  const requestOrigin = request.headers.get('origin') || '';
  if (!origins.has(requestOrigin)) return new Response('Origin not allowed', { status: 403, headers: { 'Vary': 'Origin' } });
  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': requestOrigin,
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Vary': 'Origin'
      }
    });
  }
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405, requestOrigin);

  const projectUrl = Deno.env.get('SUPABASE_URL') || '';
  const publicKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || '';
  const secretKey = Deno.env.get('SUPABASE_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!projectUrl || !publicKey || !secretKey) return jsonResponse({ error: 'Authentication service is unavailable.' }, 503, requestOrigin);

  let payload: Record<string, unknown>;
  try { payload = await request.json(); }
  catch (_) { return jsonResponse({ error: 'Invalid request.' }, 400, requestOrigin); }

  const action = payload.action;
  const username = typeof payload.username === 'string' ? payload.username.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';
  if ((action !== 'sign-in' && action !== 'recover') || !/^[a-z0-9_]{3,20}$/.test(username)) {
    return jsonResponse({ error: action === 'recover' ? recoveryMessage : genericSignInFailure }, action === 'recover' ? 202 : 400, requestOrigin);
  }
  if (action === 'sign-in' && (!password || password.length > 256)) {
    return jsonResponse({ error: genericSignInFailure }, 401, requestOrigin);
  }

  const admin = createClient(projectUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const userClient = createClient(projectUrl, publicKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const ip = getClientIp(request);
    const fingerprints = [
      `ip:${await sha256(ip)}`,
      `pair:${await sha256(`${ip}\u0000${username}`)}`
    ];
    const { data: allowed, error: throttleError } = await admin.rpc('consume_username_auth_attempt', { p_fingerprints: fingerprints });
    if (throttleError) return jsonResponse({ error: 'Authentication is temporarily unavailable.' }, 503, requestOrigin);
    if (allowed !== true) return jsonResponse({ error: 'Too many attempts. Wait a few minutes and try again.' }, 429, requestOrigin);

    const { data: profile, error: profileError } = await admin
      .from('profiles').select('id').eq('username', username).maybeSingle();
    if (profileError || !profile?.id) {
      return jsonResponse({ error: action === 'recover' ? recoveryMessage : genericSignInFailure }, action === 'recover' ? 202 : 401, requestOrigin);
    }

    const { data: userResult, error: userError } = await admin.auth.admin.getUserById(profile.id);
    const email = userResult?.user?.email;
    if (userError || !email) {
      return jsonResponse({ error: action === 'recover' ? recoveryMessage : genericSignInFailure }, action === 'recover' ? 202 : 401, requestOrigin);
    }

    if (action === 'recover') {
      const fallback = `${requestOrigin}/`;
      const redirectTo = allowedRedirect(payload.redirectTo, origins, fallback);
      const { error } = await userClient.auth.resetPasswordForEmail(email, { redirectTo });
      // Keep account existence and mail-provider errors private.
      if (error) return jsonResponse({ message: recoveryMessage }, 202, requestOrigin);
      return jsonResponse({ message: recoveryMessage }, 202, requestOrigin);
    }

    const { data, error } = await userClient.auth.signInWithPassword({ email, password });
    if (error || !data.session) return jsonResponse({ error: genericSignInFailure }, 401, requestOrigin);
    return jsonResponse({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    }, 200, requestOrigin);
  } catch (_) {
    return jsonResponse({ error: action === 'recover' ? recoveryMessage : 'Authentication is temporarily unavailable.' }, action === 'recover' ? 202 : 503, requestOrigin);
  }
});
