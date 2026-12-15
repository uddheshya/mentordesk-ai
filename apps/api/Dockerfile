FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN npm install --workspace @mentordesk/api --include-workspace-root
COPY apps/api ./apps/api
RUN npm --workspace @mentordesk/api run build
RUN npm prune --omit=dev

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/node_modules ./node_modules
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["npm", "run", "start"]
