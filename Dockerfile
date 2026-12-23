# syntax=docker/dockerfile:1

# 1. Build the phone app (Angular) and the server (NestJS). The result is plain JavaScript, the
#    same for every kind of processor, so it is built once on the build machine's own CPU.
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build
WORKDIR /src
COPY web/package.json web/package-lock.json web/
RUN cd web && npm ci --no-audit --no-fund
COPY api/package.json api/package-lock.json api/
RUN cd api && npm ci --ignore-scripts --no-audit --no-fund
COPY web web
RUN cd web && npx ng build
COPY api api
RUN cd api && npm run build

# 2. The libraries the server needs at run time, without the build tools.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY api/package.json api/package-lock.json ./
# The database driver ships ready-made binaries for every processor inside its package, so no
# install scripts (and no compiler) are needed.
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# 3. The image that runs: one process serving both the app and its API.
FROM node:22-bookworm-slim

LABEL org.opencontainers.image.title="Load" \
      org.opencontainers.image.description="Workout tracker: log sets, follow routines, see your progress" \
      org.opencontainers.image.source="https://github.com/Leshko/load-calculator"

ENV NODE_ENV=production \
    PORT=80 \
    DATA_DIR=/data \
    WEB_DIR=/app/public

WORKDIR /app
COPY --from=deps /app/node_modules node_modules
COPY --from=build /src/api/dist dist
COPY --from=build /src/web/dist/web/browser public
COPY api/package.json ./

# Everything worth keeping (database, photos, backups) lives here. Map it to a folder on the host.
VOLUME /data
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/auth/status').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

CMD ["node", "dist/main.js"]
