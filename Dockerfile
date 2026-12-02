FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/sdk-browser/package.json packages/sdk-browser/package.json
COPY packages/sdk-server/package.json packages/sdk-server/package.json
COPY dashboard/package.json dashboard/package.json
RUN npm ci
COPY dashboard dashboard
RUN npm run build -w dashboard

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/sdk-browser/package.json packages/sdk-browser/package.json
COPY packages/sdk-server/package.json packages/sdk-server/package.json
COPY dashboard/package.json dashboard/package.json
RUN npm ci --omit=dev
COPY packages packages
COPY database database
COPY locales locales
COPY api api
COPY bin bin
COPY --from=build /app/dashboard/dist dashboard/dist
RUN mkdir -p backups && chown node:node backups
USER node
VOLUME /app/backups
EXPOSE 3011
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://localhost:3011/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "packages/server/index.js"]
