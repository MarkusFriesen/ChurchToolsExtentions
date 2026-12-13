# syntax=docker/dockerfile:1

# ---- deps: install all dependencies (cached while package*.json is unchanged)
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- builder: produce the Next.js standalone build
FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# "public" may be empty / untracked in git, make sure it exists for the runner stage
RUN mkdir -p public && npm run build

# ---- runner: minimal production image
FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    SONGS_DIR=/data/songs

# The song store (SONGS_DIR) belongs to the non-root user. Mount a volume there to keep it
# across container recreation (see docker-compose.yml); a new named volume takes over this ownership.
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs \
 && mkdir -p /data/songs && chown -R nextjs:nodejs /data

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

# No secrets are baked into the image: provide CHURCHTOOLS_URL and SESSION_SECRET at runtime.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
