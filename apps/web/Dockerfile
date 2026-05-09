FROM oven/bun:1.1-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/
COPY packages ./packages
RUN bun install --frozen-lockfile
COPY apps/web ./apps/web
WORKDIR /app/apps/web
RUN bun run build

FROM oven/bun:1.1-alpine
WORKDIR /app
COPY --from=build /app/apps/web/dist ./dist
RUN bun add -g serve
EXPOSE 4173
CMD ["bunx", "serve", "-s", "dist", "-l", "4173"]
