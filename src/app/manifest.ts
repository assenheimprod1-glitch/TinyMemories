import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { id: "/", name: "Tiny Memories", short_name: "Tiny Memories", description: "Little moments. Forever memories.",
    lang: "he", dir: "rtl", start_url: "/", scope: "/", display: "standalone", background_color: "#f8f5ef", theme_color: "#f8f5ef",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose:"any" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose:"any" },{ src:"/icon-maskable.png",sizes:"512x512",type:"image/png",purpose:"maskable" }] };
}
