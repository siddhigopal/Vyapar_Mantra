const TOKEN_KEY = 'vyaparmantra_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string, rememberMe = true) {
  if (rememberMe) {
    localStorage.setItem(TOKEN_KEY, token);
    sessionStorage.removeItem(TOKEN_KEY);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

function notifyUnauthorizedIfAuthenticated(path: string, message: string) {
  if (!path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/signup')) {
    clearStoredToken();
    window.dispatchEvent(new CustomEvent('vyaparmantra:unauthorized', { detail: message }));
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.code = data?.code;
    this.data = data;
  }
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv')) {
    if (!res.ok) throw new ApiError('Export failed', res.status);
    return (await res.text()) as unknown as T;
  }

  let data: any = null;
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => null);
  } else if (!res.ok) {
    const rawText = await res.text().catch(() => '');
    const hint =
      res.status === 405
        ? 'API route not reachable (HTTP 405). Ensure backend serverless routing is configured.'
        : rawText && !rawText.trim().startsWith('<')
          ? rawText.trim().slice(0, 180)
          : `Request failed (${res.status})`;
    throw new ApiError(hint, res.status, { rawText: rawText.slice(0, 200) });
  }

  if (!res.ok) {
    const errMsg = data?.error || `Request failed (${res.status})`;
    if (res.status === 401) {
      notifyUnauthorizedIfAuthenticated(path, errMsg);
    }
    throw new ApiError(errMsg, res.status, data);
  }

  return data as T;
}

export async function streamAiChat(
  message: string,
  onEvent: (event: { type: string; data: any }) => void
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch('/api/ai/chat?stream=true', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const errMsg = errData?.error || 'AI Assistant request failed';
    if (res.status === 401) {
      notifyUnauthorizedIfAuthenticated('/api/ai/chat', errMsg);
    }
    throw new ApiError(errMsg, res.status, errData);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming is not supported by your browser.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      try {
        const parsed = JSON.parse(jsonStr);
        onEvent(parsed);
      } catch {
        // ignore partial line
      }
    }
  }
}
