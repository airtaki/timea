import type { NextConfig } from "next";

const config: NextConfig = {
  // Other devices on the home network may use the dev server. Who can connect
  // at all is decided in server.ts.
  allowedDevOrigins: ["192.168.*.*"],
};

export default config;
