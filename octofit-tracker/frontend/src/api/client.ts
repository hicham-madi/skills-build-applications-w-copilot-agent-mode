// Relative /api paths go through the Vite dev proxy, so port 8000 never needs to be public.
export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`);
  if (!response.ok) {
    let detail = `Request failed with ${response.status}`;
    try {
      const body = await response.json() as { error?: unknown; message?: unknown };
      if (typeof body.error === 'string') detail = body.error;
      else if (typeof body.message === 'string') detail = body.message;
    } catch {
      // Preserve the status-based fallback when the response has no JSON body.
    }
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}
