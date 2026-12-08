# Production image of the Angular app: build once, serve static files with Nginx (SPEC 16)
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The API address is part of the bundle. Pass the public URL of the backend:
#   docker build --build-arg API_URL=https://api.example.com .
ARG API_URL=http://localhost:3000
RUN node -e "const fs=require('fs');const f='src/environments/environment.prod.ts';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/apiUrl: '[^']*'/,\"apiUrl: '\"+process.env.API_URL+\"'\"))"
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
