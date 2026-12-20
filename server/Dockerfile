FROM node:20-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server.js ./
COPY src ./src

RUN mkdir -p /app/src/uploads && chown -R node:node /app

USER node

EXPOSE 5000

CMD ["node", "server.js"]
