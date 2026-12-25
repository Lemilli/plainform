import type {
  Answers,
  ApiErrorBody,
  Design,
  FormDetail,
  FormDoc,
  FormSummary,
  PublicForm,
  ResponsesPage,
  SaveResult,
  Summary,
  User,
} from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  errors: Record<string, string>;

  constructor(status: number, body: Partial<ApiErrorBody>) {
    super(body.message ?? "Something went wrong. Please try again.");
    this.status = status;
    this.code = body.code ?? "unknown";
    this.errors = body.errors ?? {};
  }
}

const csrfToken = () => document.cookie.match(/(?:^|; )csrftoken=([^;]+)/)?.[1] ?? "";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isFile = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": isFile ? body.type : "application/json" }),
        ...(method !== "GET" && { "X-CSRFToken": csrfToken() }),
      },
      body: body === undefined || isFile ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, { code: "offline", message: "Can't reach the server. Check your connection." });
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

export const api = {
  me: () => request<{ user: User | null; demo_available: boolean }>("GET", "/auth/me"),
  signup: (email: string, password: string) => request<{ user: User }>("POST", "/auth/signup", { email, password }),
  login: (email: string, password: string) => request<{ user: User }>("POST", "/auth/login", { email, password }),
  demo: () => request<{ user: User }>("POST", "/auth/demo"),
  logout: () => request<void>("POST", "/auth/logout"),

  listForms: () => request<{ items: FormSummary[] }>("GET", "/forms"),
  createForm: (start?: { title: string; draft_doc: FormDoc; design: Design }) =>
    request<FormDetail>("POST", "/forms", start),
  getForm: (id: string) => request<FormDetail>("GET", `/forms/${id}`),
  saveForm: (id: string, patch: { revision: number; title?: string; draft_doc?: FormDoc; design?: Design }) =>
    request<SaveResult>("PATCH", `/forms/${id}`, patch),
  deleteForm: (id: string) => request<void>("DELETE", `/forms/${id}`),
  publishForm: (id: string, revision: number) => request<FormDetail>("POST", `/forms/${id}/publish`, { revision }),
  setAvailability: (id: string, is_open: boolean) =>
    request<FormDetail>("POST", `/forms/${id}/availability`, { is_open }),

  markSeen: (id: string) => request<void>("POST", `/forms/${id}/seen`),
  uploadImage: (file: Blob) => request<{ id: string; width: number; height: number }>("POST", "/images", file),
  imageUrl: (id: string) => `/api/images/${id}`,
  listResponses: (id: string, page: number) => request<ResponsesPage>("GET", `/forms/${id}/responses?page=${page}`),
  deleteResponse: (id: string, responseId: string) => request<void>("DELETE", `/forms/${id}/responses/${responseId}`),
  getSummary: (id: string) => request<Summary>("GET", `/forms/${id}/summary`),
  csvUrl: (id: string) => `/api/forms/${id}/responses.csv`,

  getPublicForm: (publicId: string) => request<PublicForm>("GET", `/public/forms/${publicId}`),
  submitForm: (publicId: string, body: { version_id: string; token: string; answers: Answers; website: string }) =>
    request<{ ok: true }>("POST", `/public/forms/${publicId}/submissions`, body),
};
