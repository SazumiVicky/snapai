import asyncio
import base64
import hashlib
import json
import os
import shutil
import sqlite3
import struct
import time
import uuid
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
sazumi_login_sessions = {}
sazumi_weblogin_url = "https://accounts.snapchat.com/snapchat.janus.api.WebLoginService/WebLogin"
sazumi_sso_client_id = "web-calling-corp--prod"
sazumi_continue_param = "https://www.snapchat.com/web?ref=sign_in_sidebar"

def sazumi_varint(n):
    out = bytearray()
    v = int(n)
    while v >= 0x80:
        out.append((v & 0x7F) | 0x80)
        v >>= 7
    out.append(v & 0x7F)
    return bytes(out)

def sazumi_pb_bytes(fnum, data):
    if not data:
        return b""
    return sazumi_varint((fnum << 3) | 2) + sazumi_varint(len(data)) + data

def sazumi_pb_str(fnum, s):
    if not s:
        return b""
    return sazumi_pb_bytes(fnum, s.encode("utf-8"))

def sazumi_pb_varint(fnum, val):
    v = int(val)
    if v == 0:
        return b""
    return sazumi_varint((fnum << 3) | 0) + sazumi_varint(v)

def sazumi_pb_bool(fnum, val):
    if not val:
        return b""
    return sazumi_pb_varint(fnum, 1)

def sazumi_pb_decode(buf):
    fields = []
    pos = 0
    ln_total = len(buf)
    while pos < ln_total:
        tag = 0
        sh = 0
        while pos < ln_total:
            b = buf[pos]
            pos += 1
            tag |= (b & 0x7F) << sh
            if not (b & 0x80):
                break
            sh += 7
        fnum = tag >> 3
        wt = tag & 7
        if wt == 0:
            val = 0
            sh = 0
            while pos < ln_total:
                b = buf[pos]
                pos += 1
                val |= (b & 0x7F) << sh
                if not (b & 0x80):
                    break
                sh += 7
            fields.append((fnum, wt, val))
        elif wt == 2:
            ln = 0
            sh = 0
            while pos < ln_total:
                b = buf[pos]
                pos += 1
                ln |= (b & 0x7F) << sh
                if not (b & 0x80):
                    break
                sh += 7
            fields.append((fnum, wt, buf[pos:pos + ln]))
            pos += ln
        elif wt == 1:
            pos += 8
        elif wt == 5:
            pos += 4
        else:
            break
    return fields

def sazumi_pb_first_str(buf, target_num):
    for fnum, wt, val in sazumi_pb_decode(buf):
        if fnum == target_num and wt == 2:
            return val.decode("utf-8", errors="replace")
    return ""

def sazumi_pb_first_bytes(buf, target_num):
    for fnum, wt, val in sazumi_pb_decode(buf):
        if fnum == target_num and wt == 2:
            return val
    return b""

def sazumi_pb_first_int(buf, target_num):
    for fnum, wt, val in sazumi_pb_decode(buf):
        if fnum == target_num and wt == 0:
            return int(val)
    return 0

def sazumi_bytes_to_uuid(b):
    if len(b) != 16:
        return ""
    h = b.hex()
    return f"{h[0:8]}-{h[8:12]}-{h[12:16]}-{h[16:20]}-{h[20:32]}"

def sazumi_frame_grpc(msg):
    return b"\x00" + struct.pack(">I", len(msg)) + msg

def sazumi_parse_grpc(raw, headers):
    pos = 0
    msg = b""
    grpc_status = headers.get("grpc-status")
    grpc_msg = headers.get("grpc-message", "")
    while pos + 5 <= len(raw):
        flag = raw[pos]
        ln = struct.unpack(">I", raw[pos + 1:pos + 5])[0]
        body = raw[pos + 5:pos + 5 + ln]
        pos += 5 + ln
        if flag & 0x80:
            text = body.decode("utf-8", errors="replace")
            for line in text.replace("\r\n", "\n").split("\n"):
                low = line.lower()
                if low.startswith("grpc-status:"):
                    grpc_status = line.split(":", 1)[1].strip()
                elif low.startswith("grpc-message:"):
                    grpc_msg = line.split(":", 1)[1].strip()
        elif not msg:
            msg = body
    try:
        st_int = int(grpc_status) if grpc_status is not None else 0
    except Exception:
        st_int = -1
    return msg, st_int, grpc_msg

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
    return "; ".join(f"{k}={v}" for k, v in pairs.items() if all(32 <= ord(c) < 127 for c in str(v)))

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

def sazumi_update_env_file(updates):
    env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
    lines = []
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            lines = f.read().splitlines()
    seen = set()
    out = []
    for line in lines:
        if "=" in line and not line.lstrip().startswith("#"):
            key = line.split("=", 1)[0].strip()
            if key in updates:
                out.append(f"{key}={updates[key]}")
                seen.add(key)
                continue
        out.append(line)
    for k, v in updates.items():
        if k not in seen:
            out.append(f"{k}={v}")
    with open(env_path, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")
    try:
        os.chmod(env_path, 0o600)
    except Exception:
        pass
    for k, v in updates.items():
        os.environ[k] = str(v)

def sazumi_prune_login_sessions():
    now = time.time()
    dead = [sid for sid, item in sazumi_login_sessions.items() if now - item["created_at"] > 900]
    for sid in dead:
        item = sazumi_login_sessions.pop(sid, None)
        if item and item.get("session"):
            asyncio.create_task(item["session"].close())

def sazumi_build_login_identifier(identifier):
    val = identifier.strip()
    if "@" in val and "." in val.split("@", 1)[1]:
        return sazumi_pb_str(3, val)
    if val.startswith("+") and val[1:].replace(" ", "").replace("-", "").isdigit():
        return sazumi_pb_str(4, val)
    return sazumi_pb_str(2, val)

def sazumi_build_header_browser(auth_payload=b"", arkose_token="", captcha_provider=0, captcha_token=""):
    parts = [
        sazumi_pb_bytes(1, auth_payload),
        sazumi_pb_str(2, arkose_token),
        sazumi_pb_str(3, sazumi_sso_client_id),
        sazumi_pb_str(4, sazumi_continue_param),
    ]
    if captcha_provider or captcha_token:
        cp = sazumi_pb_varint(1, captcha_provider) + sazumi_pb_str(2, captcha_token)
        parts.append(sazumi_pb_bytes(7, cp))
    return b"".join(parts)

def sazumi_decode_weblogin_response(msg):
    res = {
        "status_code": 0,
        "auth_payload": b"",
        "username": "",
        "uid": "",
        "redirect_url": "",
        "client_cookie": "",
        "challenge": "",
        "challenge_meta": {},
        "error": ""
    }
    for fnum, wt, val in sazumi_pb_decode(msg):
        if fnum == 1 and wt == 0:
            res["status_code"] = int(val)
        elif fnum == 2 and wt == 2:
            res["auth_payload"] = val
        elif fnum == 3 and wt == 2:
            res["username"] = val.decode("utf-8", errors="replace")
        elif fnum == 6 and wt == 2:
            uid = sazumi_pb_first_str(val, 1)
            if uid:
                res["uid"] = uid
        elif fnum == 7 and wt == 2:
            for cnum, cwt, cval in sazumi_pb_decode(val):
                if cwt != 2:
                    continue
                if cnum == 1:
                    res["challenge"] = "otp"
                    res["challenge_meta"] = {
                        "title": sazumi_pb_first_str(cval, 1),
                        "subtitle": sazumi_pb_first_str(cval, 2),
                        "digits": sazumi_pb_first_int(cval, 3),
                        "email": sazumi_pb_first_str(cval, 6),
                        "phone": sazumi_pb_first_str(cval, 7)
                    }
                elif cnum == 2:
                    res["challenge"] = "password"
                    res["challenge_meta"] = {
                        "title": sazumi_pb_first_str(cval, 1),
                        "subtitle": sazumi_pb_first_str(cval, 2)
                    }
                elif cnum == 5:
                    res["challenge"] = "tfa"
                    res["challenge_meta"] = {
                        "title": sazumi_pb_first_str(cval, 1),
                        "subtitle": sazumi_pb_first_str(cval, 2)
                    }
                elif cnum == 12:
                    res["challenge"] = "captcha"
                    recap = sazumi_pb_first_bytes(cval, 1)
                    res["challenge_meta"] = {
                        "provider": "recaptcha",
                        "site_key": sazumi_pb_first_str(recap, 1) if recap else ""
                    }
                elif cnum == 13:
                    res["challenge"] = "totp"
                    res["challenge_meta"] = {
                        "title": sazumi_pb_first_str(cval, 3),
                        "subtitle": sazumi_pb_first_str(cval, 4)
                    }
                else:
                    res["challenge"] = f"challenge_{cnum}"
        elif fnum == 8 and wt == 2:
            res["error"] = sazumi_pb_first_str(val, 2) or "account deactivated"
        elif fnum == 9 and wt == 2:
            res["error"] = sazumi_pb_first_str(val, 2) or "account locked"
        elif fnum == 10 and wt == 2:
            res["error"] = sazumi_pb_first_str(val, 1) or "login error"
        elif fnum == 11 and wt == 2:
            ub = sazumi_pb_first_bytes(val, 1) or val
            u = sazumi_bytes_to_uuid(ub)
            if u and not res["uid"]:
                res["uid"] = u
        elif fnum == 13 and wt == 2:
            res["redirect_url"] = sazumi_pb_first_str(val, 1)
            res["client_cookie"] = sazumi_pb_first_str(val, 15)
    return res

async def sazumi_do_refresh_browserless():
    if not sazumi_state["jar"]:
        src = sazumi_load_jar()
        if not src:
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
        timeout=15
    )
    tok = r1.text.strip()
    if r1.status_code != 200 or len(tok) < 100 or tok.startswith("<") or not all(32 <= ord(c) < 127 for c in tok):
        return {"ok": False, "sso_status": r1.status_code, "tok_len": len(tok), "status": 502}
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
    return {
        "ok": True,
        "tok_len": len(tok),
        "sso_status": r1.status_code,
        "heartbeat_status": r2.status_code,
        "cred_source": sazumi_state["cred_source"],
        "uid": sazumi_state["uid"],
        "status": 200
    }

async def sazumi_finalize_login(item, parsed):
    sess = item["session"]
    jar = {}
    if parsed["redirect_url"]:
        target = parsed["redirect_url"]
        if target.startswith("/"):
            target = "https://accounts.snapchat.com" + target
        try:
            await sess.get(target, timeout=15)
        except Exception:
            pass
    for ck in sess.cookies.jar:
        dom = ck.domain or "accounts.snapchat.com"
        if "snapchat.com" in dom and ck.value:
            jar.setdefault(dom, {})[ck.name] = ck.value
    if not jar:
        for k, v in sess.cookies.items():
            if v:
                jar.setdefault("accounts.snapchat.com", {})[k] = v
    if parsed["client_cookie"]:
        jar.setdefault("accounts.snapchat.com", {})["__Host-X-Snap-Client-Cookie"] = parsed["client_cookie"]
    uid = parsed["uid"] or sazumi_state["uid"]
    sazumi_state["jar"] = jar
    if uid:
        sazumi_state["uid"] = uid
    sazumi_state["cred_source"] = "env_session"
    payload_obj = {"uid": uid, "cookies": jar}
    b64 = base64.b64encode(json.dumps(payload_obj, separators=(",", ":")).encode("utf-8")).decode("ascii")
    updates = {"SNAP_SESSION_B64": b64}
    if uid:
        updates["SNAP_USER_ID"] = uid
    sazumi_update_env_file(updates)
    ref = await sazumi_do_refresh_browserless()
    try:
        await sess.close()
    except Exception:
        pass
    return {
        "state": "ok",
        "uid": sazumi_state["uid"],
        "refreshed": bool(ref.get("ok")),
        "detail": "sesi tersimpan" if ref.get("ok") else "sesi tersimpan, refresh gagal"
    }

async def sazumi_send_weblogin(item, req_bytes):
    sess = item["session"]
    hdrs = {
        "accept": "*/*",
        "content-type": "application/grpc-web+proto",
        "x-grpc-web": "1",
        "x-user-agent": "grpc-web-javascript/0.1",
        "origin": "https://accounts.snapchat.com",
        "referer": "https://accounts.snapchat.com/accounts/v2/login"
    }
    r = await sess.post(sazumi_weblogin_url, headers=hdrs, data=sazumi_frame_grpc(req_bytes), timeout=20)
    msg, grpc_status, grpc_msg = sazumi_parse_grpc(r.content, r.headers)
    if r.status_code != 200 or grpc_status != 0:
        return {
            "state": "error",
            "http_status": r.status_code,
            "grpc_status": grpc_status,
            "detail": grpc_msg or f"grpc error {r.status_code}/{grpc_status}"
        }
    parsed = sazumi_decode_weblogin_response(msg)
    if parsed["auth_payload"]:
        item["auth_payload"] = parsed["auth_payload"]
    st = parsed["status_code"]
    if st == 1:
        return await sazumi_finalize_login(item, parsed)
    if st == 2:
        ch = parsed["challenge"] or "password"
        item["challenge"] = ch
        return {
            "state": ch,
            "login_session_id": item["sid"],
            "challenge": ch,
            "challenge_meta": parsed["challenge_meta"],
            "status_code": st,
            "grpc_status": grpc_status,
            "detail": parsed["challenge_meta"].get("subtitle") or parsed["challenge_meta"].get("title") or ch
        }
    return {
        "state": "error",
        "login_session_id": item["sid"],
        "status_code": st,
        "grpc_status": grpc_status,
        "detail": parsed["error"] or f"status {st}"
    }

async def sazumi_handle_login(request):
    sazumi_prune_login_sessions()
    data = await request.json()
    identifier = str(data.get("identifier", "")).strip()
    if not identifier:
        return web.json_response({"state": "error", "detail": "identifier kosong"}, status=400)
    arkose_token = str(data.get("arkose_token", "")).strip()
    captcha_token = str(data.get("captcha_token", "")).strip()
    captcha_provider = int(data.get("captcha_provider", 0) or 0)
    if arkose_token and not captcha_token:
        captcha_provider = 1
        captcha_token = arkose_token
    sess = cffi_requests.AsyncSession(impersonate="chrome131")
    try:
        await sess.get("https://accounts.snapchat.com/accounts/v2/login", timeout=15)
    except Exception:
        pass
    sid = str(uuid.uuid4())
    item = {
        "sid": sid,
        "session": sess,
        "auth_payload": b"",
        "identifier": identifier,
        "challenge": "",
        "created_at": time.time()
    }
    sazumi_login_sessions[sid] = item
    hb = sazumi_build_header_browser(b"", arkose_token, captcha_provider, captcha_token)
    req_bytes = sazumi_build_login_identifier(identifier) + sazumi_pb_bytes(8, hb)
    out = await sazumi_send_weblogin(item, req_bytes)
    if out.get("state") == "ok":
        sazumi_login_sessions.pop(sid, None)
    return web.json_response(out)

async def sazumi_handle_login_answer(request):
    sazumi_prune_login_sessions()
    data = await request.json()
    sid = str(data.get("login_session_id", "")).strip()
    field = str(data.get("field", "")).strip().lower()
    value = str(data.get("value", ""))
    channel = int(data.get("channel", 1) or 1)
    item = sazumi_login_sessions.get(sid)
    if not item:
        return web.json_response({"state": "error", "detail": "sesi login kedaluwarsa"}, status=404)
    if field == "password":
        ans_inner = sazumi_pb_bytes(2, sazumi_pb_str(1, value))
    elif field == "otp":
        ans_inner = sazumi_pb_bytes(1, sazumi_pb_str(1, value.strip()) + sazumi_pb_bool(2, True))
    elif field == "tfa":
        ans_inner = sazumi_pb_bytes(5, sazumi_pb_str(1, value.strip()) + sazumi_pb_bool(2, True) + sazumi_pb_varint(3, channel))
    elif field == "totp":
        ans_inner = sazumi_pb_bytes(14, sazumi_pb_bytes(3, sazumi_pb_str(1, value.strip()) + sazumi_pb_bool(2, True)))
    elif field == "captcha":
        ans_inner = sazumi_pb_bytes(13, sazumi_pb_str(1, value.strip()))
    else:
        return web.json_response({"state": "error", "detail": "field challenge tidak dikenal"}, status=400)
    hb = sazumi_build_header_browser(item["auth_payload"], "", 0, "")
    req_bytes = sazumi_pb_bytes(6, ans_inner) + sazumi_pb_bytes(8, hb)
    out = await sazumi_send_weblogin(item, req_bytes)
    if out.get("state") == "ok":
        sazumi_login_sessions.pop(sid, None)
    return web.json_response(out)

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
    app.router.add_post("/login", sazumi_handle_login)
    app.router.add_post("/login_answer", sazumi_handle_login_answer)
    app.router.add_post("/grpc", sazumi_handle_grpc)
    app.router.add_get("/ws", sazumi_handle_ws)
    web.run_app(app, host="127.0.0.1", port=port, print=None)

if __name__ == "__main__":
    sazumi_main()
