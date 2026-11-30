# OCS pilot image (go/no-go 7 Dec): one image for the API, the worker and the one-off steps (migrate, bootstrap-admin).
# The web app is built into /srv/web and served by Caddy. No secrets in the image: everything comes from the
# environment at run time (CLAUDE.md §3 rule 6). Build from the repository root:
#   docker build -f infra/pilot/Dockerfile -t ocs:<version> .
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY . .
# An optional build secret `ca` adds a corporate proxy CA for the install only; it never enters the image.
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi \
 && pnpm install --frozen-lockfile \
 && pnpm --filter @ocs/web build

FROM node:22-alpine
WORKDIR /app
RUN addgroup -S ocs && adduser -S ocs -G ocs
COPY --from=build --chown=ocs:ocs /app /app
USER ocs
ENV NODE_ENV=production
# Default: the API. The compose file runs the worker and the one-off steps with their own command.
CMD ["node", "--import", "tsx", "apps/api/src/server.ts"]
