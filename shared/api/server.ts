import "server-only";
import { backendUrl } from "./config";
import { requestApi } from "./client";

export function serverApi<T>(path: string, decode: (payload: unknown) => T) {
  return requestApi(`${backendUrl()}/api/${path}`, decode);
}
