# Tek imaj: Node API + derlenmis web arayuzu (ayni adresten sunulur).
# CI (GitHub Actions) main'e her push'ta derleyip ghcr.io'ya atar; sunucudaki watchtower yeni imaji ceker.
FROM node:22-bookworm-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node server/src ./src
COPY --chown=node:node --from=web /app/web/dist /app/web/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Sema tekrar calistirmaya dayanikli; her acilista guncellenir, sonra sunucu baslar
CMD ["sh", "-c", "node src/infrastructure/db/migrate.js && exec node src/main.js"]
