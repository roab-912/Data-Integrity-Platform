FROM node:20-alpine

WORKDIR /app

COPY services/api/package.json services/api/package-lock.json* ./
RUN npm install

COPY services/api/tsconfig.json ./
COPY shared/ ./src/shared/
COPY services/api/src/ ./src/

RUN npm run build

EXPOSE 3000

CMD ["node", "dist/index.js"]
