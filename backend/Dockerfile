FROM node:24-alpine
WORKDIR /app
RUN apk add --no-cache openssl
COPY package*.json ./
RUN npm ci
COPY . .
RUN DATABASE_URL=postgresql://localhost/build ./node_modules/.bin/prisma generate
EXPOSE 5050
USER node
CMD ["npm", "start"]
