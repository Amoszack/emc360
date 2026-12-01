FROM node:22-slim

WORKDIR /app

# Install production and build dependencies
COPY package.json bun.lock* package-lock.json* ./
RUN npm install --no-audit --no-fund

# Copy application source
COPY . .

# Build Vite frontend bundle (dist/)
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
ENV EMC_DATA_DIR=/var/data/emc360

# Persist SQLite operational database & backups on mounted volume
VOLUME ["/var/data/emc360"]

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
