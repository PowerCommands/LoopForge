FROM node:22.24.0-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:1.30.9-alpine3.24-slim AS runtime

# Apply the Alpine security fixes missing from the upstream 1.30.9 image.
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client zlib

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
