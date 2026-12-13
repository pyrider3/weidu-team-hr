FROM node:24-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev=false

COPY . .
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=3100
ENV DATA_DIR=/app/data

EXPOSE 3100
CMD ["node", "server/index.js"]
