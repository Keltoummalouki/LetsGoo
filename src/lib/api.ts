// How pages talk to the backend. Nothing else in the browser reaches the database.
export type Problem = {
  code: string;
  message: string;
  // What is wrong with each value that was sent.
  fields?: Record<string, string>;
};
export type Reply<T> = { data: T; error: null } | { data: null; error: Problem };
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// Rejects only when the server cannot be reached.
export async function send<T = unknown>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<Reply<T>> {
  const file = body instanceof Blob;
  const response = await fetch(`/api${path}`, {
    method,
    headers:
      body === undefined || file ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : file ? body : JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null);
  if (response.ok) return { data: answer as T, error: null };
  // Account routes put the problem at the top level.
  const problem = answer?.error ?? answer;
  return {
    data: null,
    error: {
      code: String(problem?.code ?? response.status),
      message: problem?.message || "Something went wrong. Please try again.",
      ...(problem?.fields && { fields: problem.fields }),
    },
  };
}
export async function get<T>(path: string, params?: Record<string, string>): Promise<T> {
  const query = params ? `?${new URLSearchParams(params)}` : "";
  const { data, error } = await send<T>("GET", path + query);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}
