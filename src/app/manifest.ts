import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LinguaCraft - Học và dạy ngoại ngữ",
    short_name: "LinguaCraft",
    description: "Không gian học tập và giảng dạy ngoại ngữ.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#7c0000",
    icons: [
      { src: "/linguacraft-mark.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
