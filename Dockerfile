FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 && ln -s /usr/bin/python3 /usr/local/bin/python && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10 --activate
WORKDIR /app/dashboard
COPY dashboard/package.json dashboard/pnpm-lock.yaml dashboard/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
WORKDIR /app
COPY app ./app
COPY schema ./schema
COPY scripts ./scripts
COPY examples ./examples
COPY dashboard ./dashboard
RUN mkdir private && cp examples/project.json private/project.json && python scripts/export_dashboard.py && node dashboard/scripts/build-ui.mjs
WORKDIR /app/dashboard
RUN pnpm prune --prod

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends python3 gosu && ln -s /usr/bin/python3 /usr/local/bin/python && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production IC_ROSTER_BIND_ADDRESS=0.0.0.0 IC_ROSTER_ENV_FILE=/app/private/local-store/oracle.env
WORKDIR /app
COPY --from=build /app/app ./app
COPY --from=build /app/schema ./schema
COPY --from=build /app/scripts/validate_sync.py ./scripts/validate_sync.py
COPY --from=build /app/examples/project.json ./examples/project.json
COPY LICENSE ./LICENSE
COPY --from=build /app/dashboard/dist ./dashboard/dist
COPY --from=build /app/dashboard/local ./dashboard/local
COPY --from=build /app/dashboard/vendor ./dashboard/vendor
COPY --from=build /app/dashboard/worker ./dashboard/worker
COPY --from=build /app/dashboard/node_modules ./dashboard/node_modules
COPY --from=build /app/dashboard/package.json ./dashboard/package.json
COPY --from=build /app/dashboard/scripts/local-server.mjs ./dashboard/scripts/local-server.mjs
COPY container/start.mjs ./container/start.mjs
COPY container/entrypoint.sh ./container/entrypoint.sh
RUN sed -i 's/\r$//' /app/container/entrypoint.sh && mkdir -p /app/private && chown -R node:node /app
VOLUME /app/private
EXPOSE 4176
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:4176/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
WORKDIR /app/dashboard
ENTRYPOINT ["sh", "/app/container/entrypoint.sh"]
CMD ["node", "--use-env-proxy", "../container/start.mjs"]
