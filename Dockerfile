# Deliberately no BuildKit "syntax" parser directive at the top of this file:
# it makes BuildKit fetch the dockerfile frontend image from Docker Hub on
# every build - a request the
# Docker daemon makes itself, which fails behind the bank's proxy (the build
# dies at line 1 with "failed to resolve source metadata for
# docker.io/docker/dockerfile:1"). Nothing here needs a newer frontend than
# the one built into Docker.

FROM node:20-alpine AS base

# Corporate proxy for build-time network access (apk/npm). Not used at
# runtime - the "runner" stage below clears these again.
ARG HTTP_PROXY
ARG HTTPS_PROXY
ARG NO_PROXY
ENV HTTP_PROXY=$HTTP_PROXY \
    HTTPS_PROXY=$HTTPS_PROXY \
    NO_PROXY=$NO_PROXY \
    http_proxy=$HTTP_PROXY \
    https_proxy=$HTTPS_PROXY \
    no_proxy=$NO_PROXY

WORKDIR /app
RUN apk add --no-cache openssl

# ---- deps ----
FROM base AS deps
COPY package.json package-lock.json* ./
COPY prisma ./prisma
RUN npm ci

# ---- build ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

# ---- runtime ----
FROM base AS runner
ENV NODE_ENV=production
# The running app talks to LDAP/Postgres directly inside the corporate
# network - it should never go through the build-time proxy.
ENV HTTP_PROXY="" HTTPS_PROXY="" NO_PROXY="" http_proxy="" https_proxy="" no_proxy=""
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma

# Document files live outside public/ (unlike news images in corporate-portal)
# since access to them must go through the ACL-checked download route, not
# Next's unauthenticated static file server - see lib/storage/local.ts.
RUN mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
