import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/workspace", "/settings", "/projects", "/memory", "/artifacts", "/login", "/reset-password"]
    },
    sitemap: new URL("/sitemap.xml", siteUrl).toString()
  };
}
