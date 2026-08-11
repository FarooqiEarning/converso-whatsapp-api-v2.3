# ==========================================
# PHASE 1: BUILD STAGE
# ==========================================
FROM node:22-alpine AS builder

# Install build dependencies for native modules compilation
RUN apk add --no-cache python3 make g++ gcc libc6-compat

WORKDIR /app

# Copy package lockfiles first to maximize caching
COPY package*.json ./
COPY saas-portal/package.json ./saas-portal/

# Install dependencies (workspaces will be linked)
RUN npm ci
# Copy core API files
COPY src/ ./src/
COPY prisma/ ./prisma/
COPY public/ ./public/
COPY tsup.config.ts tsconfig.json runWithProvider.js ./
# Generate Prisma Client
RUN npm run db:generate

# Build the main API
RUN npm run build:api

# Compile the Prisma seed script using tsup
RUN npx tsup prisma/seed.ts --outDir prisma/dist --format cjs

# Prune devDependencies to keep node_modules minimal for production
RUN npm prune --omit=dev


# ==========================================
# PHASE 2: RUNTIME STAGE
# ==========================================
FROM node:22-alpine AS runner

# Install essential runtime utilities
RUN apk add --no-cache ffmpeg openssl tzdata ca-certificates bash

WORKDIR /app

# Set default timezone (can be overridden via ENV)
ENV TZ=America/Sao_Paulo
ENV NODE_ENV=production
ENV PORT=8990

# Pre-create data directories and set permissions for the non-root user
RUN mkdir -p /app/instances /app/store && \
    chown -R node:node /app

# Copy production assets and code from builder
COPY --chown=node:node --from=builder /app/package.json ./package.json
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node --from=builder /app/prisma ./prisma
COPY --chown=node:node --from=builder /app/public ./public
COPY --chown=node:node --from=builder /app/runWithProvider.js ./runWithProvider.js

# Copy and set executable permissions for entrypoint script
COPY --chown=node:node Docker/scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Install healthcheck script locally
COPY --chown=node:node <<'EOF' /app/healthcheck.js
const http = require('http');
const options = {
  host: 'localhost',
  port: process.env.PORT || 8990,
  timeout: 2000,
  path: '/'
};
const request = http.request(options, (res) => {
  process.exit(res.statusCode === 200 ? 0 : 1);
});
request.on('error', () => {
  process.exit(1);
});
request.end();
EOF

# Switch to the standard non-root node user
USER node

EXPOSE 8990

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
