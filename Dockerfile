# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
WORKDIR /app

# --- development: full dependencies and hot reload (source mounted by compose)
FROM base AS development
ENV NODE_ENV=development
# Non-root so the dist/ it writes through the bind mount is not owned by root
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
# --ignore-scripts: skips the husky `prepare` script (there is no .git here)
RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 \
    npm ci --ignore-scripts
COPY --chown=node:node . .
EXPOSE 3000
CMD ["npm", "run", "start:dev"]

# --- build: compiles TypeScript to dist
FROM base AS build
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts
COPY . .
RUN npm run build

# --- production: runtime dependencies and dist only, as the non-root user
FROM base AS production
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# --omit=optional: drops ts-node/typescript, pulled in as an optional peer of
# typeorm (only needed by the migration CLI in development)
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --omit=optional --ignore-scripts
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/main.js"]
