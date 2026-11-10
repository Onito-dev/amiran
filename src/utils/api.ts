const TOKEN_KEY = 'amirant_token';
let referralCapture: Promise<void> | null = null;
export function captureReferral(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const code = new URL(window.location.href).searchParams.get('ref');
  if (!code) return referralCapture || Promise.resolve();
  if (!referralCapture) referralCapture = fetch('/api/v1/referrals/capture', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
  }).then(response => { if (!response.ok) referralCapture = null; }).catch(() => { referralCapture = null; });
  return referralCapture;
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // storage unavailable (private mode) — session won't persist across reloads
  }
}

export interface ApiFetchOptions extends RequestInit {
  auth?: boolean;
}

// fetch wrapper that attaches the Bearer session token.
// On 401 the session is cleared so the UI can fall back to the logged-out state.
export async function apiFetch(input: string, options: ApiFetchOptions = {}): Promise<Response> {
  await captureReferral();
  const { auth = true, headers, ...rest } = options;

  const finalHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };
  if (auth) {
    const token = getToken();
    if (token) {
      finalHeaders['Authorization'] = `Bearer ${token}`;
    }
  }

  const response = await fetch(input, { ...rest, headers: finalHeaders });

  if (response.status === 401) {
    setToken(null);
  }

  return response;
}
