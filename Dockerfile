FROM node:22-alpine
WORKDIR /app
COPY home.html index.html online.html online.mjs engine.mjs chess.js LICENSE ./
RUN mkdir /data && chown node:node /data
USER node
ENV PORT=8080 ROOMS_FILE=/data/rooms.json
EXPOSE 8080
VOLUME ["/data"]
CMD ["node","online.mjs"]
