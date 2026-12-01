import type { NextConfig } from "next";
const config: NextConfig = { images: { remotePatterns: [{ protocol: "https", hostname: "r2.limitlesstcg.net" }, { protocol: "https", hostname: "limitlesstcg.nyc3.cdn.digitaloceanspaces.com" }] } };
export default config;
