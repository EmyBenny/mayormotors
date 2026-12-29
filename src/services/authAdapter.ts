/**
 * Open-preview authentication adapter for Mayor Motors.
 *
 * Authentication is intentionally kept open for preview mode.
 * When OAuth 2.0 / OIDC or Firebase Auth is enabled later, wire the provider
 * inside this adapter so UI components stay unchanged.
 */

export interface AuthSessionUser {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'sales_agent' | 'customer';
}

export interface AuthSessionState {
  status: 'open_preview' | 'authenticated';
  openPreview: boolean;
  oauthConfigured: boolean;
  providerLabel: string;
  user: AuthSessionUser | null;
}

export async function fetchSessionState(): Promise<AuthSessionState> {
  try {
    const response = await fetch('/api/auth/session', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error('Session endpoint unavailable');
    }
    return (await response.json()) as AuthSessionState;
  } catch {
    return {
      status: 'open_preview',
      openPreview: true,
      oauthConfigured: false,
      providerLabel: 'OAuth 2.0 Ready (Open Preview)',
      user: null,
    };
  }
}

export function getAuthHeaders(): Record<string, string> {
  // Future OAuth Bearer token held strictly in memory goes here.
  return {
    'X-Requested-With': 'MayorMotorsWeb',
  };
}
