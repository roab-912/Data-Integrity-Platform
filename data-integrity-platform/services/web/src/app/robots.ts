import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const base = env.appUrl.replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Authenticated areas and API routes must not be indexed.
      disallow: ["/app", "/admin", "/api"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}
