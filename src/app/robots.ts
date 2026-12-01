import type { MetadataRoute } from "next";
import { publicCanonical } from "@/lib/tenant-public";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/c/"],
      disallow: ["/admin", "/platform", "/centres", "/home", "/api/", "/login"],
    },
    sitemap: publicCanonical("/sitemap.xml"),
  };
}
