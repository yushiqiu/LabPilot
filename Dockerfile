FROM node:24-bookworm-slim

ENV NODE_ENV=production PORT=4174 HOST=0.0.0.0
WORKDIR /app

COPY server.js labpilot-store.js literature-search.js qwen-stream.js sync-sources.js ./
COPY dist/ ./dist/

RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 4174

CMD ["node", "server.js"]
