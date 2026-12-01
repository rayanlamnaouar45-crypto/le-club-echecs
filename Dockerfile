FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir /data && chown node:node /data
# Tout le reste du dépôt est copié : le serveur lit ses pages, ses modules et ses
# données à l’exécution, et une liste écrite à la main finit toujours par être en
# retard d’un fichier — c’est ce qui était arrivé (not-found.mjs, engine.mjs,
# lexique.html, chess-pieces.mjs manquaient : l’image ne démarrait pas).
COPY --chown=node:node . .
USER node
ENV PORT=8080 ROOMS_FILE=/data/rooms.json
EXPOSE 8080
VOLUME ["/data"]
CMD ["node","online.mjs"]
