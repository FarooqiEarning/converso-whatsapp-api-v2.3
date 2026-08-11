# ==========================================
# PHASE 1: BUILD STAGE
# ==========================================
FROM node:22-alpine AS builder

# Install build dependencies
RUN apk add --no-cache libc6-compat

WORKDIR /app

# Copy root and workspace package definitions
COPY package*.json ./
COPY saas-portal/package.json ./saas-portal/

# Install workspace dependencies
RUN npm ci

# Copy the entire codebase
COPY . .

# Set production environment and disable Next telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Support custom API URL injection at build-time (Next.js inlines NEXT_PUBLIC_ variables)
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

# Build the portal using npm workspaces
RUN npm run build:portal


# ==========================================
# PHASE 2: RUNTIME STAGE
# ==========================================
FROM node:22-alpine AS runner

WORKDIR /app

# Configure standalone Next.js environment
ENV NODE_ENV=production
ENV PORT=3767
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1

# Pre-create folder and set ownership for non-root user
RUN mkdir -p /app && chown -R node:node /app

# Copy standalone build outputs (compiled code + pruned dependencies)
COPY --chown=node:node --from=builder /app/saas-portal/.next/standalone ./
COPY --chown=node:node --from=builder /app/saas-portal/.next/static ./saas-portal/.next/static

# Use non-root node user
USER node

# Health check script to verify the standalone web server is responding
COPY --chown=node:node <<'EOF' /app/healthcheck.js
const http = require('http');
const options = {
  host: 'localhost',
  port: process.env.PORT || 3767,
  timeout: 2000,
  path: '/login'
};
const request = http.request(options, (res) => {
  // Accept standard successful responses
  process.exit((res.statusCode >= 200 && res.statusCode < 400) ? 0 : 1);
});
request.on('error', () => {
  process.exit(1);
});
request.end();
EOF

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node /app/healthcheck.js

EXPOSE 3767

# Next.js standalone entrypoint is server.js under the project's directory path
CMD ["node", "saas-portal/server.js"]
