import { config } from "../config";

export function anchoringHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...extra,
  };
  if (config.anchoringInternalSecret) {
    headers["x-internal-secret"] = config.anchoringInternalSecret;
  }
  return headers;
}
