import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: ["WhatsApp", "facebookexternalhit"], allow: ["/$", "/auth$", "/invite$", "/share-logo.jpg$"], disallow: "/" },
      { userAgent: "*", disallow: "/" },
    ],
  };
}
