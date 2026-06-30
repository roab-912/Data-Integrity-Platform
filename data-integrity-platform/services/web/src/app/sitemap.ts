import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

/** Public, indexable routes. The /app and /admin areas stay out of the sitemap. */
const PATHS = [
  "/",
  "/pricing",
  "/verify",
  "/download",
  "/solutions",
  "/solutions/rh-finance",
  "/solutions/it-cyber",
  "/solutions/juridique",
  "/solutions/qualite",
  "/solutions/immobilier",
  "/privacy",
  "/cgv",
  "/mentions-legales",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = env.appUrl.replace(/\/$/, "");
  const lastModified = new Date();
  return PATHS.map((path) => ({
    url: `${base}${path}`,
    lastModified,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path.startsWith("/solutions") || path === "/pricing" ? 0.8 : 0.5,
  }));
}
