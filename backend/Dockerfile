FROM node:20-slim

# Install Chrome dependencies + audio + display
RUN apt-get update && apt-get install -y \
    wget gnupg ca-certificates procps libxss1 \
    libgtk-3-0 libgbm1 libasound2 libxshmfence1 \
    libnss3 libxrandr2 libxcomposite1 libxcursor1 \
    libxdamage1 libxi6 libxtst6 libatk1.0-0 libatk-bridge2.0-0 \
    libdrm2 libegl1 libepoxy0 libgl1 libglx0 \
    fonts-liberation fontconfig \
    xvfb pulseaudio \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
RUN npx playwright install chromium

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
ENV DISPLAY=:99

EXPOSE 3000

CMD ["sh", "-c", "Xvfb :99 -screen 0 1280x720x24 & pulseaudio --start && node dist/server.js"]
