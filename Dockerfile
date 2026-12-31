FROM node:24-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
    curl \
    unzip \
    fonts-liberation \
    fonts-noto-core \
    fonts-noto-color-emoji \
    ca-certificates \
    dbus \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace/snapai
COPY package.json package-lock.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --omit=dev
RUN node node_modules/playwright-core/cli.js install-deps chromium \
 && curl -fsSL -o /tmp/chrome.zip https://storage.googleapis.com/chrome-for-testing-public/161.0.8219.4/linux64/chrome-linux64.zip \
 && unzip -q /tmp/chrome.zip -d /opt \
 && chmod -R a+rX /opt/chrome-linux64 \
 && ln -sf /opt/chrome-linux64/chrome /usr/local/bin/chromium \
 && rm /tmp/chrome.zip \
 && rm -rf /var/lib/apt/lists/*

COPY light_server.js start_light.sh ./
COPY profile/ ./profile/

ENV NODE_ENV=production \
    PORT=3002 \
    HOST=0.0.0.0 \
    CHROME_PATH=/usr/local/bin/chromium \
    HEADLESS=1

EXPOSE 3002
CMD ["node", "light_server.js"]
