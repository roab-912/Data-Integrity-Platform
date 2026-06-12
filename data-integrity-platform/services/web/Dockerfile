# ── Builder ────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY services/web/package.json services/web/package-lock.json* ./
RUN npm install

COPY services/web/ ./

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
