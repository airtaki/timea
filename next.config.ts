import type { NextConfig } from "next";

const config: NextConfig = {
  // Other devices on the home network may use the dev server. Who can connect
  // at all is decided in server.ts.
  allowedDevOrigins: ["192.168.*.*"],
  // Its badge would cover the start of the timeline. Errors still show.
  devIndicators: false,
};

export default config;
