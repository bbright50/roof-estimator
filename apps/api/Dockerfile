FROM oven/bun:1.1-alpine
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json ./apps/api/
COPY packages ./packages
RUN bun install --frozen-lockfile
COPY apps/api ./apps/api
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["bun", "run", "src/server.ts"]
