export async function readJsonBody<T extends Record<string, unknown> = Record<string, unknown>>(
  request: Request
): Promise<T | null> {
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as T;
    }
    return null;
  } catch {
    return null;
  }
}

export async function readJsonResponse<T>(
  response: Response
): Promise<T | null> {
  try {
    const parsed: unknown = await response.json();
    if (parsed !== undefined && parsed !== null) {
      return parsed as T;
    }
    return null;
  } catch {
    return null;
  }
}
