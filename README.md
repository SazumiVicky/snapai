# snapai

[English](README.md) | [Bahasa Indonesia](README.id.md)

snapai is a small HTTP server that lets you talk to Snapchat My AI from your own apps. You send a question over HTTP, it passes the message to My AI using a regular Snapchat account, waits for the reply and hands it back as JSON. It can also send an image along with the question so My AI can look at it.

This is an unofficial project and it is not affiliated with, endorsed by or connected to Snap Inc. in any way.

## Features

- Simple HTTP API, just call `GET /?q=hello` and get a JSON reply back
- Send images (PNG, JPG or GIF) with your question through `POST /`
- Tokens refresh on their own every 7 minutes without a browser
- Built in `/switch` page to log in to a Snapchat account and save the session
- Optional HTTP proxy for the login step
- Light on resources, usually around 150 MB of RAM with replies in under a second
- Requests go through a single queue so replies never get mixed up

## How it works

There are two processes. `node_server.js` is the HTTP server and speaks the Snapchat web chat protocol (gRPC Web). It starts `sazumi_cffi_bridge.py` next to it, a tiny Python service that uses curl_cffi to make requests that look like Chrome, which Snapchat needs for login tokens and session refresh. You only run the Node server, it takes care of the bridge.

## Requirements

- Node.js 22 or newer
- Python 3.10 or newer with the packages from `requirements.txt` (if they are missing the server falls back to `uv run` when uv is installed)
- A Snapchat account that has My AI available
- Chromium or Google Chrome, only needed when you log in through `/switch`

## Installation

```bash
git clone https://github.com/SazumiVicky/snapai.git
cd snapai
pip install -r requirements.txt
cp .env.example .env
```

There are no npm dependencies, so you do not need to run `npm install`.

## Configuration

All settings live in `.env`. The server reads it on start and also writes the session back into it after a login or a token refresh, so keep the file writable.

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `3003` | HTTP port |
| `BRIDGE_PORT` | `9456` | Internal port for the Python bridge |
| `PYTHON_BIN` | `python3` | Python command used to start the bridge |
| `SNAP_SESSION_B64` | empty | Snapchat session, filled in by `/switch` |
| `SNAP_USER_ID` | empty | Snapchat user UUID, filled in by `/switch` |
| `SNAP_MYAI_CONV` | empty | UUID of the My AI conversation for the account |
| `SWITCH_PASSWORD` | random | Password for the `/switch` page |
| `CDP_URL` | local port 9333 | DevTools endpoint of the Chromium used by `/switch` |
| `DISABLE_CDP_FALLBACK` | empty | Set to `1` to stop falling back to the browser for token refresh |
| `SWITCH_PROXY_HOST` | empty | Proxy host for the login step |
| `SWITCH_PROXY_PORT` | empty | Proxy port |
| `SWITCH_PROXY_USER` | empty | Proxy username |
| `SWITCH_PROXY_PASS` | empty | Proxy password |
| `SNAP_HOST_LABEL` | hostname | Label shown on the `/switch` page |
| `SNAP_ENV_PATH` | `./.env` | Custom path of the env file the bridge reads and updates |
| `SYNC_ENV_PATH` | empty | Another env file that should also receive the new session after a login |

If `SWITCH_PASSWORD` is left empty the server makes up a random one on every start and prints it in the `READY` log line.

Treat `.env` like a password. Anyone who has your `SNAP_SESSION_B64` can use your Snapchat account, so never commit it or share it.

## Getting a session

The easiest way to get a session is the `/switch` page. It drives a real Chromium through the DevTools protocol, logs in to Snapchat web and saves the cookies into `.env`.

1. Start Chromium with remote debugging turned on

```bash
chromium --headless=new --remote-debugging-port=9333 --user-data-dir=/tmp/snapai-chrome
```

2. Make sure `CDP_URL` in `.env` points to that port, then start the server with `npm start`
3. Open `/switch` on the server in your browser and unlock it with `SWITCH_PASSWORD`
4. Enter your Snapchat username or email and password. If Snapchat asks for a code, a captcha or a "Confirm It's You" check, the page will tell you what to do. For the email check just open the link Snapchat sends you
5. When the page says the login worked, the session is saved and the server restarts by itself

After that you can shut Chromium down. Do not open the same account session in another browser at the same time, because Snapchat rotates the cookies and the saved session can stop working.

If the page could not find the My AI conversation, fill in `SNAP_MYAI_CONV` yourself. You can find it by opening the My AI chat on Snapchat web, the conversation UUID is in the address bar.

## Running locally

```bash
npm start
```

When everything is ready you will see a line like this in the log

```
READY {"port":3003,"bridge_port":9456,"token_source":"browserless","cred_source":"env","conv_version":"0","switch_password":"..."}
```

To keep it running in the background you can use pm2, systemd, screen or whatever you normally use.

## Running with Docker

The image works on any Docker host, VPS or PaaS that can build a Dockerfile. It does not bundle Chromium, so the simplest path is to get a session on your own machine first and then give the container your `.env`.

```bash
docker build -t snapai .
docker run -d --name snapai -p 3003:3003 -v "$(pwd)/.env:/app/.env" snapai
```

Mounting `.env` as a file is better than `--env-file`, because the server writes refreshed cookies back into it and they survive a restart that way. If your platform only lets you set environment variables, put the values from `.env` there. It will work, you just have to update `SNAP_SESSION_B64` by hand when the session dies.

## API

All responses are JSON. Requests are handled one at a time in order.

### Ask a question

```bash
curl "http://localhost:3003/?q=hello"
```

```json
{"status":true,"q":"hello","reply":"Hey there! How can I help you today?","ms":648}
```

`GET /q=hello` works too if you cannot use query strings.

### Send an image

Use `POST /` with a JSON body. `media` can be an image URL, a base64 string or a data URI.

```bash
curl -X POST http://localhost:3003/ \
  -H "Content-Type: application/json" \
  -d '{"q":"what is in this picture?","media":"https://example.com/cat.jpg"}'
```

Or upload the file with multipart form data, using the fields `q` and `media`.

```bash
curl -X POST http://localhost:3003/ \
  -F "q=what is in this picture?" \
  -F "media=@cat.jpg"
```

```json
{"status":true,"q":"what is in this picture?","reply":"That looks like an orange cat sleeping on a couch.","ms":2140}
```

A plain text body sent as `text/plain` is also accepted and treated as the question. The body limit is 25 MB.

### Errors

```json
{"status":false,"error":"empty query"}
```

You get status 400 for a bad or empty request, 413 when the body is too large and 500 when Snapchat fails to answer.

### Status

```bash
curl http://localhost:3003/status
```

```json
{"status":"ready","mode":"node_grpc_cffi","token_source":"browserless","credential_source":"env","port":3003,"bridge_port":9456,"uid_loaded":true,"token_age_sec":42,"conv_version":"1234","node_rss_mb":61.3}
```

`status` stays at `initializing` until the first token is ready.

### Switch page

`GET /switch` serves the login page. It talks to `/switch/auth`, `/switch/meta`, `/switch/login`, `/switch/answer`, `/switch/state` and `/switch/reset`. You normally never call those by hand.

## Troubleshooting

### Every request fails with a token error

The session has most likely expired or was logged out. Log in again through `/switch` or paste a fresh `SNAP_SESSION_B64` into `.env` and restart.

### The session keeps dying a few minutes after login

Something else is using the same cookies, usually the browser you logged in with or another copy of the server. Run only one instance per account and close the login browser.

### `SNAP_MYAI_CONV missing` in the log

The conversation id is empty. Fill it in as described in the session section.

### `bridge startup timeout`

The Python bridge could not start. Check that the packages from `requirements.txt` are installed for the Python in `PYTHON_BIN` and that `BRIDGE_PORT` is free.

### `/switch` says it cannot reach the browser

Chromium is not running or `CDP_URL` points to the wrong port. Open the `CDP_URL` address yourself and check that it returns JSON.

### My AI ignores the image

Only PNG, JPG and GIF are supported. Video and audio are not accepted by Snapchat web for My AI.

## License

Released under the MIT License. See [LICENSE](LICENSE) for the full text.
