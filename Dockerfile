FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
RUN install -d -o node -g node node_modules dist dist/server /data
USER node
RUN npm ci --omit=optional --ignore-scripts --no-audit --no-fund && node scripts/embed.mjs && node --check dist/server/index.js
EXPOSE 8080
CMD ["node","standalone/server.mjs"]
