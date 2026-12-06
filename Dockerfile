# ---- Base ----
FROM node:24-alpine AS base

WORKDIR /app

COPY package*.json ./

# ---- Dependencies ----
FROM base AS dependencies

RUN apk add --no-cache python3 make g++

RUN npm ci

# ---- Production ----
FROM dependencies AS production

COPY . .

# Preserve database migrations
RUN mkdir -p /app/migrations \
    && cp -R /app/data/migrations/. /app/migrations/

# Initialize database and start bot
ENTRYPOINT ["sh", "-c", "mkdir -p /app/data/migrations && cp -R /app/migrations/. /app/data/migrations/ && npx drizzle-kit migrate && exec npm start"]
