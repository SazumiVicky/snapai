import asyncio
import base64
import json
import os
from aiohttp import web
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
sazumi_loaded = ""
sazumi_session = cffi_requests.AsyncSession(impersonate="chrome131")

def sazumi_env_path():
    explicit = os.environ.get("SNAP_ENV_PATH", "").strip()
    if explicit:
        return explicit
    here = os.path.dirname(os.path.abspath(__file__))
    local = os.path.join(here, ".env")
    if os.path.isfile(local):
        return local
    return os.path.abspath(os.path.join(here, "..", "..", ".env"))

def sazumi_read_env_session():
    path = sazumi_env_path()
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("SNAP_SESSION_B64="):
                    return line.split("=", 1)[1].strip().strip('"')
    return os.environ.get("SNAP_SESSION_B64", "").strip()

def sazumi_load_jar():
    global sazumi_loaded
    b64 = sazumi_read_env_session()
    if not b64:
        return ""
    if b64 == sazumi_loaded and sazumi_state["jar"]:
        return sazumi_state["cred_source"] or "env_session"
    data = json.loads(base64.b64decode(b64).decode("utf-8"))
    if data.get("uid"):
        sazumi_state["uid"] = str(data["uid"])
    sazumi_state["jar"] = data.get("cookies", {})
    if data.get("tok"):
        sazumi_state["tok"] = str(data["tok"])
    sazumi_state["cred_source"] = "env_session"
    sazumi_state["cookie"] = sazumi_cookie_header("web.snapchat.com")
    sazumi_loaded = b64
    return "env_session"

def sazumi_cookie_header(target_host):
    pairs = {}
    for host, cmap in sazumi_state["jar"].items():
        h = host.lstrip(".")
        if target_host == h or target_host.endswith("." + h):
            pairs.update(cmap)
    return "; ".join(f"{k}={v}" for k, v in pairs.items() if all(32 <= ord(c) < 127 for c in str(v)))

def sazumi_merge_set_cookies(resp, default_host):
    changed = False
    for c in resp.cookies.jar:
        name = c.name
        value = c.value or ""
        host = c.domain or default_host
        targets = [h for h, cmap in sazumi_state["jar"].items() if name in cmap]
        if host not in targets:
            targets.append(host)
        for h in targets:
            bucket = sazumi_state["jar"].setdefault(h, {})
            if value:
                if bucket.get(name) != value:
                    bucket[name] = value
                    changed = True
            elif name in bucket:
                del bucket[name]
                changed = True
    return changed

def sazumi_persist_session():
    global sazumi_loaded
    path = sazumi_env_path()
    if not os.path.isfile(path):
        return
    payload = {"uid": sazumi_state["uid"], "cookies": sazumi_state["jar"]}
    if sazumi_state["tok"]:
        payload["tok"] = sazumi_state["tok"]
    b64 = base64.b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii")
    with open(path, encoding="utf-8") as fh:
        lines = fh.read().splitlines()
    out = []
    seen = False
    for line in lines:
        if line.startswith("SNAP_SESSION_B64="):
            out.append("SNAP_SESSION_B64=" + b64)
            seen = True
        else:
            out.append(line)
    if not seen:
        out.append("SNAP_SESSION_B64=" + b64)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write("\n".join(out) + "\n")
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)
    os.environ["SNAP_SESSION_B64"] = b64
    sazumi_loaded = b64

async def sazumi_cached_ok():
    tok = sazumi_state["tok"]
    if not tok:
        return False
    cookie = sazumi_cookie_header("web.snapchat.com")
    r = await sazumi_session.post(
        "https://web.snapchat.com/web-chat-session/refresh?client_id=web-calling-corp--prod",
        headers={
            "origin": "https://www.snapchat.com",
            "referer": "https://www.snapchat.com/",
            "cookie": cookie,
            "authorization": "Bearer " + tok,
            "accept": "*/*"
        },
        timeout=15,
        allow_redirects=False,
        discard_cookies=True
    )
    if r.status_code == 200:
        if sazumi_merge_set_cookies(r, "web.snapchat.com"):
            sazumi_persist_session()
        sazumi_state["cookie"] = sazumi_cookie_header("web.snapchat.com")
        return True
    return False

async def sazumi_do_refresh_browserless():
    sazumi_load_jar()
    if not sazumi_state["jar"]:
        return {"ok": False, "error": "no credentials source", "status": 400}
    sso_cookie = sazumi_cookie_header("accounts.snapchat.com")
    if not sso_cookie:
        return {"ok": False, "error": "empty accounts cookies", "status": 400}
    r1 = await sazumi_session.post(
        "https://accounts.snapchat.com/accounts/sso?client_id=web-calling-corp--prod",
        headers={
            "origin": "https://www.snapchat.com",
            "referer": "https://www.snapchat.com/",
            "cookie": sso_cookie,
            "accept": "*/*"
        },
        timeout=15,
        allow_redirects=False,
        discard_cookies=True
    )
    tok = r1.text.strip()
    redirected = r1.status_code in (301, 302, 303, 307, 308)
    bad = redirected or r1.status_code != 200 or len(tok) < 100 or tok.startswith("<") or not all(32 <= ord(c) < 127 for c in tok)
    if bad:
        if await sazumi_cached_ok():
            return {
                "ok": True,
                "tok_len": len(sazumi_state["tok"]),
                "sso_status": r1.status_code,
                "cred_source": "cached",
                "uid": sazumi_state["uid"],
                "status": 200
            }
        loc = r1.headers.get("location", "")
        error = "session revoked" if redirected and "/v2/login" in loc else "sso failed"
        return {"ok": False, "error": error, "sso_status": r1.status_code, "tok_len": len(tok), "status": 502}
    changed = sazumi_merge_set_cookies(r1, "accounts.snapchat.com")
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
        timeout=15,
        allow_redirects=False,
        discard_cookies=True
    )
    if r2.status_code == 200:
        changed = sazumi_merge_set_cookies(r2, "web.snapchat.com") or changed
    sazumi_state["tok"] = tok
    sazumi_state["cookie"] = sazumi_cookie_header("web.snapchat.com")
    sazumi_persist_session()
    return {
        "ok": True,
        "tok_len": len(tok),
        "sso_status": r1.status_code,
        "heartbeat_status": r2.status_code,
        "cred_source": sazumi_state["cred_source"],
        "uid": sazumi_state["uid"],
        "status": 200
    }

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
    if data.get("tok") and data.get("persist"):
        sazumi_persist_session()
    return web.json_response({"ok": True})

async def sazumi_handle_refresh_browserless(_request):
    res = await sazumi_do_refresh_browserless()
    status = res.pop("status", 200)
    return web.json_response(res, status=status)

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
    r = await sazumi_session.post(target, headers=hdrs, data=body, timeout=20, discard_cookies=True)
    out_hdrs = {}
    for k in ("content-type", "grpc-status", "grpc-message"):
        v = r.headers.get(k)
        if v is not None:
            out_hdrs[k] = v
    return web.Response(status=r.status_code, body=r.content, headers=out_hdrs)

async def sazumi_handle_ws(request):
    ws_client = web.WebSocketResponse()
    await ws_client.prepare(request)
    target = request.query.get("target", "")
    if not target.startswith("wss://"):
        await ws_client.close()
        return ws_client
    hdrs = {
        "origin": "https://www.snapchat.com",
        "cookie": sazumi_state["cookie"]
    }
    ws_up = await sazumi_session.ws_connect(target, headers=hdrs, timeout=20)

    async def sazumi_up_to_down():
        try:
            while True:
                msg, flags = await ws_up.recv()
                if flags & 0x02:
                    await ws_client.send_bytes(msg)
                else:
                    await ws_client.send_str(msg.decode("utf-8", errors="ignore") if isinstance(msg, (bytes, bytearray)) else str(msg))
        except Exception:
            pass
        finally:
            await ws_client.close()

    async def sazumi_down_to_up():
        try:
            async for m in ws_client:
                if m.type == web.WSMsgType.BINARY:
                    await ws_up.send(m.data, flags=0x02)
                elif m.type == web.WSMsgType.TEXT:
                    await ws_up.send(m.data.encode("utf-8"), flags=0x01)
                elif m.type in (web.WSMsgType.CLOSE, web.WSMsgType.ERROR):
                    break
        except Exception:
            pass
        finally:
            try:
                await ws_up.close()
            except Exception:
                pass

    await asyncio.gather(sazumi_up_to_down(), sazumi_down_to_up())
    return ws_client

def sazumi_main():
    port = int(os.environ.get("BRIDGE_PORT", "9456"))
    app = web.Application(client_max_size=16 * 1024 * 1024)
    app.router.add_get("/health", sazumi_handle_health)
    app.router.add_post("/config", sazumi_handle_config)
    app.router.add_post("/refresh_browserless", sazumi_handle_refresh_browserless)
    app.router.add_post("/grpc", sazumi_handle_grpc)
    app.router.add_get("/ws", sazumi_handle_ws)
    web.run_app(app, host="127.0.0.1", port=port, print=None)

if __name__ == "__main__":
    sazumi_main()
