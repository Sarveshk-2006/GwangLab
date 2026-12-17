import { Platform } from 'react-native';
import { apiRequest } from '../api/client';
import { SkinProfileInfo, UserInfo } from '../context/AuthContext';

interface GoogleAuthResponse {
  token: string;
  user: UserInfo;
  skinProfile: SkinProfileInfo | null;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleNamespace {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => GoogleTokenClient;
    };
  };
}

let gsiLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Identity Services is only available in a browser.'));
  }

  const win = window as unknown as { google?: GoogleNamespace };
  if (win.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Could not load Google Sign-In. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

export async function signInWithGoogleOAuth(clientId: string): Promise<GoogleAuthResponse> {
  if (Platform.OS !== 'web') {
    throw new Error(
      'Google OAuth on iOS/Android requires an Expo development build with native Google Sign-In configured.'
    );
  }

  await loadGoogleIdentityScript();
  const win = window as unknown as { google?: GoogleNamespace };
  const oauth2 = win.google?.accounts?.oauth2;

  if (!oauth2) {
    throw new Error('Google Sign-In library did not initialize.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google sign-in was cancelled.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Google popup could not be opened. Please allow popups.'));
      },
    });

    client.requestAccessToken({ prompt: 'select_account' });
  });

  return apiRequest<GoogleAuthResponse>('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ accessToken }),
  });
}
