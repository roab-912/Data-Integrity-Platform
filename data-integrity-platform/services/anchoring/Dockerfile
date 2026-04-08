FROM node:20-alpine

WORKDIR /app

COPY services/anchoring/package.json services/anchoring/package-lock.json* ./
RUN npm install

COPY services/anchoring/tsconfig.json ./
COPY services/anchoring/anchoring.config.json ./
COPY contracts/abi/ ./contracts/abi/
COPY shared/ ./src/shared/
COPY services/anchoring/src/ ./src/

RUN npm run build

EXPOSE 3001

CMD ["node", "dist/index.js"]
