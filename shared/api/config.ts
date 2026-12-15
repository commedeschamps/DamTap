/** Read only on the server/configuration side; never import into browser modules. */
export function backendUrl(): string {
  const raw =
    process.env.BACKEND_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:8080");
  if (!raw) throw new Error("BACKEND_URL is required in production");
  const url = new URL(raw);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error(
      "BACKEND_URL must be an HTTP(S) origin without credentials",
    );
  return url.origin;
}
