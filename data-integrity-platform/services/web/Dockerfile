# ── Builder ────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY services/web/package.json services/web/package-lock.json* ./
RUN npm install

COPY services/web/ ./

# NEXT_PUBLIC_* vars are inlined into the client bundle at build time, so the
# hash algorithm used for in-browser file hashing must be set before `next build`.
ARG NEXT_PUBLIC_HASH_ALGORITHM=keccak-256
ENV NEXT_PUBLIC_HASH_ALGORITHM=$NEXT_PUBLIC_HASH_ALGORITHM

# Produces .next/standalone (self-contained Node server)
RUN npm run build

# ── Runner ─────────────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3002
ENV HOSTNAME=0.0.0.0

# Next.js standalone output + static assets + public files
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3002

CMD ["node", "server.js"]
