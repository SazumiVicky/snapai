FROM node:24-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
RUN pip3 install --no-cache-dir --break-system-packages -r requirements.txt

COPY package.json node_server.js sazumi_cffi_bridge.py sazumi_export_session.py ./
COPY .env ./.env

ENV NODE_ENV=production \
    PORT=3003 \
    HOST=0.0.0.0 \
    PYTHON_BIN=python3 \
    DISABLE_CDP_FALLBACK=1

EXPOSE 3003
CMD ["node", "node_server.js"]
