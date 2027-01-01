
# Stage 1: Install dependencies
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS base
FROM base AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS runtime-deps
RUN npm prune --omit=dev --ignore-scripts

# Stage 2: Build the application
FROM base AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
RUN npm run build

# Stage 3: Minimal production runtime
FROM base AS runtime
# Use the pinned image's installed packages without fetching mutable updates.
RUN mkdir -p /dirs/tmp && chmod 1777 /dirs/tmp \
    && apk --no-network add ca-certificates-bundle alpine-baselayout-data \
    && apk --no-network --no-scripts del busybox alpine-baselayout musl-utils apk-tools

FROM scratch AS runner
# Keep Alpine libraries, certificates and package metadata for image scanners.
COPY --from=runtime /etc/ /etc/
COPY --from=runtime /lib/ /lib/
COPY --from=runtime /usr/lib/ /usr/lib/
COPY --from=runtime /dirs/ /
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME="0.0.0.0"
ENV PORT=3000

# Match the builder's Node binary without shipping npm, its dependencies or a shell.
COPY --from=runtime /usr/local/bin/node /usr/local/bin/node
ENV PATH="/usr/local/bin:/usr/bin:/bin"

COPY --from=builder --chown=1001:1001 /app/public ./public
COPY --from=builder --chown=1001:1001 /app/.next/standalone ./
COPY --from=builder --chown=1001:1001 /app/.next/static ./.next/static
COPY --from=builder --chown=1001:1001 /app/dist ./dist
COPY --chown=1001:1001 deploy/render-start.mjs deploy/catalog-start.mjs ./

COPY --from=runtime-deps --chown=1001:1001 /app/node_modules ./node_modules

USER 1001:1001

EXPOSE 3000

CMD ["node", "catalog-start.mjs"]
