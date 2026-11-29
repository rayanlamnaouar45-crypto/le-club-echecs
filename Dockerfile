FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir /data && chown node:node /data
COPY club-overview.mjs club-refresh.mjs correspondence-rules.mjs correspondence.mjs correspondance.html correspondance.css correspondance-ui.mjs preferences-core.mjs preferences-service.mjs preferences-ui.mjs preferences-page.mjs preferences.css parametres.html challenges.mjs defis.html defis.css defis-ui.mjs clubs.html clubs-ui.mjs clubs.css clubs.mjs coach.html coach.css coach-core.mjs coach-chat.mjs coach-plan.mjs statistiques.html stats-ui.mjs stats-core.mjs stats-service.mjs stats.css direct.html live-ui.mjs live.css live-service.mjs club-atmosphere.css club-nav.js club-lobby.mjs club-daily.json club-hero.jpg OPENING-DATA-LICENSE.md ouvertures.html opening-ui.mjs opening-core.mjs opening-service.mjs opening-db.mjs opening-broadcasts.sqlite bot-ui.mjs bot-engine.mjs bot-offline.js classements.html rankings-ui.js rankings.mjs communaute.html social-ui.js community.mjs tournois.html tournament-ui.js tournaments.mjs tournament-rules.mjs club-ui.css entrainement.html training.js training-puzzles.json analyse.html analysis.js openings.json OPENINGS-LICENSE home.html index.html online.html matchmaking.html compte.html joueurs.html online.mjs accounts.mjs engine.mjs chess.js LICENSE ./
COPY bibliotheque.html ./
COPY library ./library
COPY assets/archive-hero.jpg ./assets/archive-hero.jpg
COPY tools/prepare-library.mjs ./tools/prepare-library.mjs
RUN node tools/prepare-library.mjs
USER node
ENV PORT=8080 ROOMS_FILE=/data/rooms.json
EXPOSE 8080
VOLUME ["/data"]
CMD ["node","online.mjs"]
