# The website pages, served by nginx, which also shares the API requests out
# between the API copies (nginx.conf). compose.yaml in the project root uses it.

# Step 1: build the pages.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# The API is on the same address as the pages. This wins over frontend/.env,
# which still gives the CAPTCHA site key.
ENV VITE_API_BASE_URL=/api/v1
RUN npm run build

# Step 2: keep only the finished pages. This nginx does not run as root.
FROM nginxinc/nginx-unprivileged:1.30-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --start-interval=2s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
