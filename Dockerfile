FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir /data && chown node:node /data
COPY LICENSE DATA.md OPENING-DATA-LICENSE.md OPENINGS-LICENSE PAWN-LICENSE CHESSPGN-LICENSE PIECES-LICENSE \
  accounts.mjs analyse.html analysis.js bibliotheque.css bibliotheque.html \
  bibliotheque.js bibliotheque.json bot-engine.mjs bot-offline.js bot-ui.mjs challenges.mjs chess.js classements.html \
  club-atmosphere.css club-daily.json club-hero.jpg club-lobby.mjs club-nav.js club-overview.mjs club-refresh.mjs \
  club-ui.css clubs-ui.mjs clubs.css clubs.html clubs.mjs coach-chat.mjs coach-core.mjs coach-plan.mjs coach.css \
  coach.html communaute.html community.mjs compte.html correspondance-ui.mjs correspondance.css correspondance.html \
  correspondence-rules.mjs correspondence.mjs defis-ui.mjs defis.css defis.html direct.html editorial.mjs engine.mjs \
  entrainement.html home.html index.html joueurs.html live-service.mjs live-ui.mjs live.css matchmaking.html online.html \
  online.mjs opening-broadcasts.sqlite opening-core.mjs opening-db.mjs opening-service.mjs opening-ui.mjs openings.json \
  ouvertures.html parametres.html preferences-core.mjs preferences-page.mjs preferences-service.mjs preferences-ui.mjs \
  preferences.css rankings-ui.js rankings.mjs social-ui.js statistiques.html stats-core.mjs stats-service.mjs \
  stats-ui.mjs stats.css tournament-rules.mjs tournament-ui.js tournaments.mjs tournois.html training-puzzles.json \
  training.js ./
COPY assets ./assets
USER node
ENV PORT=8080 ROOMS_FILE=/data/rooms.json
EXPOSE 8080
VOLUME ["/data"]
CMD ["node","online.mjs"]
