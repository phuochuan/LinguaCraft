import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FunChinese - Học tiếng Trung",
    short_name: "FunChinese",
    description: "Học tiếng Trung và luyện thi HSK mỗi ngày.",
    start_url: "/home/student",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#6750a4",
    icons: [
      { src: "/favicon-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "/favicon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
