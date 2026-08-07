# API Deu Negócio — deploy no Render (Node 22 + SQLite)
FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY src ./src
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3333
ENV SQLITE_PATH=/app/data/deu-negocio.sqlite

EXPOSE 3333

CMD ["npm", "start"]
