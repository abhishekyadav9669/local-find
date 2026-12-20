// In development Vite and Express run on separate ports. A hosted build serves
// the frontend and API from the same origin unless a public API URL is provided.
export const API_BASE = import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5002' : window.location.origin);
