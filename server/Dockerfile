# syntax=docker/dockerfile:1.7

FROM node:24-bookworm-slim AS dependencies

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./

RUN npm ci


FROM dependencies AS build

COPY tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src

RUN npm run build


FROM node:24-bookworm-slim AS runtime

ENV NODE_ENV=production

WORKDIR /app

RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    curl \
  && mkdir -p /app/certs \
  && curl -fsSL \
    https://truststore.pki.rds.amazonaws.com/af-south-1/af-south-1-bundle.pem \
    -o /app/certs/af-south-1-bundle.pem \
  && chown -R node:node /app/certs \
  && rm -rf /var/lib/apt/lists/*

ENV RDS_CA_CERT_PATH=/app/certs/af-south-1-bundle.pem
ENV NODE_EXTRA_CA_CERTS=/app/certs/af-south-1-bundle.pem

COPY package.json package-lock.json ./

RUN npm ci --omit=dev --omit=optional --omit=peer \
  && npm cache clean --force \
  && rm -rf \
    /usr/local/lib/node_modules/npm \
    /usr/local/bin/npm \
    /usr/local/bin/npx

COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/generated ./generated
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/prisma.config.ts ./prisma.config.ts

USER node

EXPOSE 5050

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:5050/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]

CMD ["node", "dist/src/server.js"]
