// src/api/client.ts reads import.meta.env.VITE_API_URL, which Vite provides in the browser.
// The backend tests run it in plain Node, so this declares the same thing for this tsconfig only.
// (The root tsconfig doesn't include this file; it gets the real type from vite/client.)
interface ImportMeta {
  readonly env: Record<string, string | undefined>;
}
