import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // it used to be called that
  redirects: async () => [{ source: "/work/yourvault", destination: "/work/yanto", permanent: true }],
};

export default nextConfig;
