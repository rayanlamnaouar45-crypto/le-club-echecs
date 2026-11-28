FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir /data && chown node:node /data
COPY communaute.html social-ui.js community.mjs tournois.html tournament-ui.js tournaments.mjs tournament-rules.mjs club-ui.css entrainement.html training.js training-puzzles.json analyse.html analysis.js openings.json OPENINGS-LICENSE home.html index.html online.html matchmaking.html compte.html joueurs.html online.mjs accounts.mjs engine.mjs chess.js LICENSE ./
USER node
ENV PORT=8080 ROOMS_FILE=/data/rooms.json
EXPOSE 8080
VOLUME ["/data"]
CMD ["node","online.mjs"]
