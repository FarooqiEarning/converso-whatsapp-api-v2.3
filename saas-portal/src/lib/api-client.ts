const API_URL = "https://whatsapp.api.conversoempire.world";

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

async function request<T = any>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  orgId?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (orgId) headers["x-org-id"] = orgId;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      errorMessage = body.message || body.error || errorMessage;
    } catch {
      // ignore parse error
    }

    if (response.status === 401) {
      // Try auto-refresh
      const refreshToken = localStorage.getItem("saas_refresh_token");
      if (refreshToken && token) {
        try {
          const refreshRes = await fetch(`${API_URL}/saas/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken }),
          });
          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            localStorage.setItem("saas_token", refreshData.token);
            if (refreshData.refreshToken) {
              localStorage.setItem("saas_refresh_token", refreshData.refreshToken);
            }
            // Retry the original request with new token
            headers["Authorization"] = `Bearer ${refreshData.token}`;
            const retryRes = await fetch(`${API_URL}${path}`, { ...options, headers });
            if (retryRes.ok) return retryRes.json();
          }
        } catch {
          // Refresh failed
        }
      }
    }

    throw new ApiError(errorMessage, response.status);
  }

  if (response.status === 204) return {} as T;
  return response.json();
}

export const apiClient = {
  get: <T = any>(path: string, token?: string | null, orgId?: string | null, options?: RequestInit) =>
    request<T>(path, options, token, orgId),

  post: <T = any>(path: string, body: any, token?: string | null, orgId?: string | null) =>
    request<T>(path, { method: "POST", body: JSON.stringify(body) }, token, orgId),

  put: <T = any>(path: string, body: any, token?: string | null, orgId?: string | null) =>
    request<T>(path, { method: "PUT", body: JSON.stringify(body) }, token, orgId),

  delete: <T = any>(path: string, token?: string | null, orgId?: string | null) =>
    request<T>(path, { method: "DELETE" }, token, orgId),

  instanceRequest: <T = any>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    apiKey: string,
    body?: any
  ) =>
    request<T>(
      path,
      {
        method,
        headers: { apikey: apiKey },
        body: body ? JSON.stringify(body) : undefined,
      }
    ),
};
