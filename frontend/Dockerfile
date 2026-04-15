FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install

COPY src ./src
COPY vite.config.js ./
COPY index.html ./

CMD ["npm", "run", "dev"]
