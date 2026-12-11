import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  logging: { incomingRequests: { ignore: [/\/api\/auth\/(?:verify-email|reset-password|callback\/)/, /\/reset-password\?/] } },
};

export default process.env.SENTRY_AUTH_TOKEN ? withSentryConfig(nextConfig, {
  authToken: process.env.SENTRY_AUTH_TOKEN,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: !process.env.CI,
  telemetry: false,
}) : nextConfig;
