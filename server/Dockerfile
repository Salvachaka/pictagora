FROM node:24-alpine

WORKDIR /app
COPY server ./server
COPY LICENSE ./LICENSE

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8787
ENV DB_PATH=/data/pictagora.sqlite

VOLUME ["/data"]
EXPOSE 8787

CMD ["node", "server/index.mjs"]
