import asyncio
import base64
import hashlib
import json
import os
import shutil
import sqlite3
from aiohttp import web
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from curl_cffi import requests as cffi_requests

sazumi_state = {
    "tok": "",
    "cookie": "",
    "uid": "",
    "cred_source": "",
    "jar": {},
    "ua": "SnapchatWeb/14.33.0 PROD (linux 0.0.0; chrome 131.0.0.0)",
    "cof": "CgzSlcAC/JCyAYqXuwE="
}
sazumi_session = cffi_requests.AsyncSession(impersonate="chrome131")
sazumi_aes_key = hashlib.pbkdf2_hmac("sha1", b"peanuts", b"saltysalt", 1, 16)

def sazumi_decrypt_cookie(enc, plain):
    if plain:
        return plain
    if not enc:
        return ""
    if enc[:3] in (b"v10", b"v11"):
        ct = enc[3:]
        dec = Cipher(algorithms.AES(sazumi_aes_key), modes.CBC(b" " * 16)).decryptor()
        raw = dec.update(ct) + dec.finalize()
        pad = raw[-1]
        if 1 <= pad <= 16:
            raw = raw[:-pad]
        for candidate in (raw, raw[32:] if len(raw) > 32 else b""):
            if not candidate:
                continue
            try:
                s = candidate.decode("utf-8")
                if all(32 <= ord(c) <= 126 for c in s):
                    return s
            except Exception:
                pass
        return ""
    return enc.decode("utf-8", errors="ignore")

def sazumi_load_jar():
    b64 = os.environ.get("SNAP_SESSION_B64", "").strip()
    if b64:
        data = json.loads(base64.b64decode(b64).decode("utf-8"))
        if data.get("uid"):
            sazumi_state["uid"] = str(data["uid"])
        sazumi_state["jar"] = data.get("cookies", {})
        sazumi_state["cred_source"] = "env_session"
        return "env_session"
    sf = os.environ.get("SNAP_SESSION_FILE", "").strip()
    if sf and os.path.exists(sf):
        with open(sf, "r", encoding="utf-8") as f:
            data = json.load(f)
        if data.get("uid"):
            sazumi_state["uid"] = str(data["uid"])
        sazumi_state["jar"] = data.get("cookies", {})
        sazumi_state["cred_source"] = "session_file"
        return "session_file"
    db = os.environ.get("SNAP_COOKIES_DB", "").strip()
    if not db:
        cand = os.path.join(os.path.dirname(os.path.abspath(__file__)), "profile", "Default", "Cookies")
        if os.path.exists(cand):
            db = cand
    if db and os.path.exists(db):
        tmp = f"/tmp/sazumi_ck_{os.getpid()}.db"
        shutil.copy2(db, tmp)
        try:
            conn = sqlite3.connect(tmp)
            rows = conn.execute("SELECT host_key, name, value, encrypted_value FROM cookies WHERE host_key LIKE '%snapchat.com'").fetchall()
            conn.close()
        finally:
            try:
                os.remove(tmp)
            except Exception:
                pass
        jar = {}
        for host, name, val, enc in rows:
            dec = sazumi_decrypt_cookie(enc, val)
            if dec:
                jar.setdefault(host, {})[name] = dec
        sazumi_state["jar"] = jar
        sazumi_state["cred_source"] = "cookies_db"
        return "cookies_db"
    return ""

def sazumi_cookie_header(target_host):
    pairs = {}
    for host, cmap in sazumi_state["jar"].items():
        h = host.lstrip(".")
        if target_host == h or target_host.endswith("." + h):
            pairs.update(cmap)
    return "; ".join(f"{k}={v}" for k, v in pairs.items())

def sazumi_merge_set_cookies(resp, default_host):
    updated = False
    for k, v in resp.cookies.items():
        if v:
            sazumi_state["jar"].setdefault(default_host, {})[k] = v
            updated = True
    sf = os.environ.get("SNAP_SESSION_FILE", "").strip()
    if updated and sf and os.access(os.path.dirname(sf) or ".", os.W_OK):
        try:
            with open(sf, "w", encoding="utf-8") as f:
                json.dump({"uid": sazumi_state["uid"], "cookies": sazumi_state["jar"]}, f)
        except Exception:
            pass

async def sazumi_handle_health(_request):
    return web.json_response({"ok": True, "has_tok": bool(sazumi_state["tok"]), "has_cookie": bool(sazumi_state["cookie"]), "cred_source": sazumi_state["cred_source"]})

async def sazumi_handle_config(request):
    data = await request.json()
    if "tok" in data:
        sazumi_state["tok"] = str(data["tok"])
    if "cookie" in data:
        sazumi_state["cookie"] = str(data["cookie"])
    if "cof" in data and data["cof"]:
        sazumi_state["cof"] = str(data["cof"])
    if "uid" in data and data["uid"]:
        sazumi_state["uid"] = str(data["uid"])
    return web.json_response({"ok": True})

async def sazumi_handle_refresh_browserless(_request):
    if not sazumi_state["jar"]:
        src = sazumi_load_jar()
        if not src:
            return web.json_response({"ok": False, "error": "no credentials source"}, status=400)
    sso_cookie = sazumi_cookie_header("accounts.snapchat.com")
    if not sso_cookie:
        return web.json_response({"ok": False, "error": "empty accounts cookies"}, status=400)
    r1 = await sazumi_session.post(
        "https://accounts.snapchat.com/accounts/sso?client_id=web-calling-corp--prod",
        headers={
            "origin": "https://www.snapchat.com",
            "referer": "https://www.snapchat.com/",
            "cookie": sso_cookie,
            "accept": "*/*"
        },
        timeout=15
    )
    tok = r1.text.strip()
    if r1.status_code != 200 or len(tok) < 100:
        return web.json_response({"ok": False, "sso_status": r1.status_code, "tok_len": len(tok)}, status=502)
    sazumi_merge_set_cookies(r1, "accounts.snapchat.com")
    web_cookie = sazumi_cookie_header("web.snapchat.com")
    r2 = await sazumi_session.post(
        "https://web.snapchat.com/web-chat-session/refresh?client_id=web-calling-corp--prod",
        headers={
            "origin": "https://www.snapchat.com",
            "referer": "https://www.snapchat.com/",
            "cookie": web_cookie,
            "authorization": "Bearer " + tok,
            "accept": "*/*"
        },
        timeout=15
    )
    if r2.status_code == 200:
        sazumi_merge_set_cookies(r2, "web.snapchat.com")
    sazumi_state["tok"] = tok
    sazumi_state["cookie"] = sazumi_cookie_header("web.snapchat.com")
    return web.json_response({
        "ok": True,
        "tok_len": len(tok),
        "sso_status": r1.status_code,
        "heartbeat_status": r2.status_code,
        "cred_source": sazumi_state["cred_source"],
        "uid": sazumi_state["uid"]
    })

async def sazumi_handle_grpc(request):
    target = request.headers.get("x-sazumi-target", "")
    if not target.startswith("https://"):
        return web.Response(status=400, text="bad target")
    body = await request.read()
    hdrs = {
        "accept": "*/*",
        "content-type": request.headers.get("content-type", "application/grpc-web+proto"),
        "x-grpc-web": "1",
        "x-user-agent": "grpc-web-javascript/0.1",
        "x-snap-client-user-agent": sazumi_state["ua"],
        "origin": "https://www.snapchat.com",
        "referer": "https://www.snapchat.com/",
        "authorization": "Bearer " + sazumi_state["tok"],
        "cookie": sazumi_state["cookie"]
    }
    cof = request.headers.get("mcs-cof-ids-bin") or sazumi_state["cof"]
    if cof:
        hdrs["mcs-cof-ids-bin"] = cof
    r = await sazumi_session.post(target, headers=hdrs, data=body, timeout=20)
    out_hdrs = {}
    for k in ("content-type", "grpc-status", "grpc-message"):
        v = r.headers.get(k)
        if v is not None:
            out_hdrs[k] = v
    return web.Response(status=r.status_code, body=r.content, headers=out_hdrs)

async def sazumi_handle_ws(request):
    ws_client = web.WebSocketResponse()
    await ws_client.prepare(request)
    hdrs = {
        "Origin": "https://www.snapchat.com",
        "Sec-WebSocket-Protocol": f"snap-ws-auth, {sazumi_state['tok']}",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "Accept-Language": "en-US,en;q=0.9",
        "Cookie": sazumi_state["cookie"]
    }
    up = await sazumi_session.ws_connect("wss://aws.duplex.snapchat.com/snapchat.gateway.Gateway/WebSocketConnect", headers=hdrs, timeout=15)
    async def sazumi_up_to_down():
        try:
            while True:
                data, _flags = await up.arecv()
                if not data:
                    break
                await ws_client.send_bytes(data)
        except Exception:
            pass
        finally:
            await ws_client.close()
    t = asyncio.create_task(sazumi_up_to_down())
    try:
        async for msg in ws_client:
            if msg.type == web.WSMsgType.BINARY:
                await up.asend(msg.data)
    finally:
        t.cancel()
        try:
            await up.aclose()
        except Exception:
            pass
    return ws_client

sazumi_port = int(os.environ.get("BRIDGE_PORT", "9456"))
sazumi_app = web.Application()
sazumi_app.router.add_get("/health", sazumi_handle_health)
sazumi_app.router.add_post("/config", sazumi_handle_config)
sazumi_app.router.add_post("/refresh_browserless", sazumi_handle_refresh_browserless)
sazumi_app.router.add_post("/grpc", sazumi_handle_grpc)
sazumi_app.router.add_get("/ws", sazumi_handle_ws)
web.run_app(sazumi_app, host="127.0.0.1", port=sazumi_port, print=None)
