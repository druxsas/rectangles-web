import type { MetadataRoute } from "next";
import { publicUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: publicUrl() }, { url: `${publicUrl()}/styleguide` }];
}
