import http from "node:http"
import fs from "node:fs"
import { parseEnv } from "node:util"
import crypto from "node:crypto"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { spawn, spawnSync } from "node:child_process"

const sazumi_dir = path.dirname(fileURLToPath(import.meta.url))
function sazumi_load_env() {
  const envPath = path.join(sazumi_dir, ".env")
  if (!fs.existsSync(envPath)) return
  const values = parseEnv(fs.readFileSync(envPath, "utf8"))
  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined || process.env[key] === "") process.env[key] = value
  }
}

sazumi_load_env()

const sazumi_port = Number(process.env.PORT || 3003)
const sazumi_bridge_port = Number(process.env.BRIDGE_PORT || 9456)
const sazumi_cdp_url = process.env.CDP_URL || ""
const sazumi_myai_conv = process.env.SNAP_MYAI_CONV || "REDACTED_SNAP_MYAI_CONV"
const sazumi_myai_uid = "b42f1f70-5a8b-4c53-8c25-34e7ec9e6781"
const sazumi_cof = "CgzSlcAC/JCyAYqXuwE="
const sazumi_refresh_ms = 7 * 60 * 1000

const sazumi_ctx = {
  uid: process.env.SNAP_USER_ID || "",
  uidBytes: process.env.SNAP_USER_ID ? sazumi_uuid_bytes(process.env.SNAP_USER_ID) : null,
  convBytes: sazumi_uuid_bytes(sazumi_myai_conv),
  refreshedAt: 0,
  tokenSource: "",
  credSource: "",
  ready: false,
  bridgeProc: null,
  convVersion: 0n,
  lastMid: 0,
  queue: Promise.resolve()
}

function sazumi_uuid_bytes(u) {
  const hex = u.replace(/-/g, "")
  const out = new Uint8Array(16)
  for (let i = 0; i < 16; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function sazumi_bytes_uuid(b) {
  const h = Buffer.from(b).toString("hex")
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20, 32)
}

function sazumi_varint(n) {
  let v = typeof n === "bigint" ? n : BigInt(n)
  const out = []
  while (v >= 0x80n) {
    out.push(Number((v & 0x7fn) | 0x80n))
    v >>= 7n
  }
  out.push(Number(v & 0x7fn))
  return out
}

function sazumi_pb_bytes(fieldNum, bytes) {
  return new Uint8Array([...sazumi_varint((fieldNum << 3) | 2), ...sazumi_varint(bytes.length), ...bytes])
}

function sazumi_pb_varint(fieldNum, val) {
  return new Uint8Array([...sazumi_varint((fieldNum << 3) | 0), ...sazumi_varint(val)])
}

function sazumi_pb_uuid(fieldNum, uuidBytes) {
  return sazumi_pb_bytes(fieldNum, sazumi_pb_bytes(1, uuidBytes))
}

function sazumi_concat(parts) {
  let len = 0
  for (const p of parts) len += p.length
  const out = new Uint8Array(len)
  let off = 0
  for (const p of parts) {
    out.set(p, off)
    off += p.length
  }
  return out
}

function sazumi_pb_decode(buf) {
  const fields = []
  let pos = 0
  while (pos < buf.length) {
    let tag = 0n
    let shift = 0n
    while (pos < buf.length) {
      const b = buf[pos++]
      tag |= BigInt(b & 0x7f) << shift
      if ((b & 0x80) === 0) break
      shift += 7n
    }
    const num = Number(tag >> 3n)
    const wt = Number(tag & 7n)
    if (wt === 0) {
      let val = 0n
      let s = 0n
      while (pos < buf.length) {
        const b = buf[pos++]
        val |= BigInt(b & 0x7f) << s
        if ((b & 0x80) === 0) break
        s += 7n
      }
      fields.push({ num, wt, val })
    } else if (wt === 2) {
      let len = 0
      let s = 0
      while (pos < buf.length) {
        const b = buf[pos++]
        len |= (b & 0x7f) << s
        if ((b & 0x80) === 0) break
        s += 7
      }
      fields.push({ num, wt, bytes: buf.subarray(pos, pos + len) })
      pos += len
    } else if (wt === 1) {
      pos += 8
    } else if (wt === 5) {
      pos += 4
    } else {
      break
    }
  }
  return fields
}

function sazumi_frame_grpc(buf) {
  const out = new Uint8Array(buf.byteLength + 5)
  new DataView(out.buffer).setUint32(1, buf.byteLength, false)
  out.set(buf, 5)
  return out
}

function sazumi_parse_grpc(raw, hdrs) {
  let off = 0
  let msg = null
  let status = null
  let err = ""
  while (off + 5 <= raw.byteLength) {
    const flag = raw[off]
    const len = new DataView(raw.buffer, raw.byteOffset + off + 1, 4).getUint32(0, false)
    const chunk = raw.subarray(off + 5, off + 5 + len)
    off += 5 + len
    if (flag === 0) msg = chunk
    else if (flag === 128) {
      const txt = new TextDecoder().decode(chunk)
      for (const line of txt.split(/\r?\n/)) {
        const i = line.indexOf(":")
        if (i > 0) {
          const k = line.slice(0, i).trim().toLowerCase()
          const v = line.slice(i + 1).trim()
          if (k === "grpc-status") status = Number(v)
          if (k === "grpc-message") err = decodeURIComponent(v)
        }
      }
    }
  }
  if (status === null) {
    const hs = hdrs.get("grpc-status")
    status = hs !== null ? Number(hs) : 0
  }
  if (!err && hdrs.get("grpc-message")) err = decodeURIComponent(hdrs.get("grpc-message"))
  return { msg, status, err }
}

function sazumi_extract_text(contentBytes) {
  const outer = sazumi_pb_decode(contentBytes)
  const f2 = outer.find((f) => f.num === 2 && f.wt === 2)
  if (!f2) return ""
  const inner = sazumi_pb_decode(f2.bytes)
  const f1 = inner.find((f) => f.num === 1 && f.wt === 2)
  return f1 ? new TextDecoder().decode(f1.bytes) : ""
}

function sazumi_parse_deltasync(msgBytes) {
  const top = sazumi_pb_decode(msgBytes)
  let version = 0n
  const messages = []
  for (const f of top) {
    if (f.num === 1 && f.wt === 0 && f.val > version) version = f.val
    if (f.num === 4 && f.wt === 2) {
      const entry = sazumi_pb_decode(f.bytes)
      let mid = 0n
      let sender = ""
      let text = ""
      for (const ef of entry) {
        if (ef.num === 1 && ef.wt === 0) mid = ef.val
        if (ef.num === 2 && ef.wt === 2) {
          const sf = sazumi_pb_decode(ef.bytes).find((x) => x.num === 1 && x.wt === 2)
          if (sf && sf.bytes.length === 16) sender = sazumi_bytes_uuid(sf.bytes)
        }
        if (ef.wt === 2 && !text) {
          const env = sazumi_pb_decode(ef.bytes)
          const cb = env.find((x) => x.num === 4 && x.wt === 2)
          if (cb) {
            const t = sazumi_extract_text(cb.bytes)
            if (t) text = t
          }
          if (!text) {
            for (const sub of env) {
              if (sub.wt === 2) {
                const t2 = sazumi_extract_text(sub.bytes)
                if (t2) {
                  text = t2
                  break
                }
              }
            }
          }
        }
      }
      if (mid > 0n) messages.push({ mid: Number(mid), sender, text })
    }
  }
  return { version, messages }
}

function sazumi_has_python_deps() {
  const py = process.env.PYTHON_BIN || "python3"
  const check = spawnSync(py, ["-c", "import curl_cffi, aiohttp, cryptography"], { stdio: "ignore" })
  return check.status === 0
}

async function sazumi_start_bridge() {
  const scriptPath = path.join(sazumi_dir, "sazumi_cffi_bridge.py")
  const py = process.env.PYTHON_BIN || "python3"
  const direct = sazumi_has_python_deps()
  const cmd = direct ? py : "uv"
  const args = direct ? [scriptPath] : ["run", "--with", "curl_cffi", "--with", "aiohttp", "--with", "cryptography", "python3", scriptPath]
  const proc = spawn(cmd, args, {
    env: { ...process.env, BRIDGE_PORT: String(sazumi_bridge_port) },
    stdio: ["ignore", "ignore", "pipe"]
  })
  sazumi_ctx.bridgeProc = proc
  for (let i = 0; i < 80; i++) {
    await new Promise((r) => setTimeout(r, 250))
    try {
      const res = await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/health")
      if (res.ok) return
    } catch {}
  }
  throw new Error("bridge startup timeout")
}

async function sazumi_refresh_browserless() {
  const res = await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/refresh_browserless", { method: "POST" })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) {
    throw new Error("browserless refresh failed: " + JSON.stringify(data))
  }
  if (data.uid && !sazumi_ctx.uid) {
    sazumi_ctx.uid = String(data.uid)
    sazumi_ctx.uidBytes = sazumi_uuid_bytes(sazumi_ctx.uid)
  }
  sazumi_ctx.tokenSource = "browserless"
  sazumi_ctx.credSource = String(data.cred_source || "")
  sazumi_ctx.refreshedAt = Date.now()
  sazumi_ctx.ready = true
}

async function sazumi_refresh_cdp() {
  const cdpUrl = sazumi_cdp_url || "http://127.0.0.1:9444/json"
  const targets = await (await fetch(cdpUrl)).json()
  const page = targets.find((t) => t.type === "page" && t.url && t.url.includes("snapchat.com"))
  if (!page) throw new Error("snapchat page target missing")
  const cdp = new globalThis.WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    cdp.addEventListener("open", res, { once: true })
    cdp.addEventListener("error", rej, { once: true })
  })
  const expr = `(() => Promise.resolve((() => {
    const a = window.webpackChunk_snapchat_web_calling_app
    let r = null
    a.push([[Symbol("s")], {}, (x) => { r = x }])
    a.pop()
    const st = r(68047).M.getState()
    return Promise.resolve(r(85997).c()).then((tok) => ({ tok: String(tok || ""), cookie: String(document.cookie || ""), uid: String(st.auth.userId || "") }))
  })()))()`
  const data = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      try { cdp.close() } catch {}
      reject(new Error("cdp token timeout"))
    }, 10000)
    cdp.addEventListener("message", (ev) => {
      const m = JSON.parse(String(ev.data))
      if (m.id === 1) {
        clearTimeout(timer)
        cdp.close()
        if (m.error) reject(m.error)
        else resolve(m.result.result.value)
      }
    })
    cdp.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, returnByValue: true, awaitPromise: true } }))
  })
  if (!data || !data.tok || !data.uid) throw new Error("empty cdp auth context")
  sazumi_ctx.uid = data.uid
  sazumi_ctx.uidBytes = sazumi_uuid_bytes(data.uid)
  const cfg = await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/config", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tok: data.tok, cookie: data.cookie, cof: sazumi_cof, uid: data.uid })
  })
  if (!cfg.ok) throw new Error("bridge config failed")
  sazumi_ctx.tokenSource = "cdp"
  sazumi_ctx.credSource = "cdp"
  sazumi_ctx.refreshedAt = Date.now()
  sazumi_ctx.ready = true
}

async function sazumi_refresh_token() {
  try {
    await sazumi_refresh_browserless()
    if (!sazumi_ctx.uid) {
      await sazumi_resolve_uid_fallback()
    }
    return
  } catch (err) {
    if (sazumi_cdp_url || process.env.DISABLE_CDP_FALLBACK !== "1") {
      try {
        await sazumi_refresh_cdp()
        return
      } catch {}
    }
    throw err
  }
}

async function sazumi_resolve_uid_fallback() {
  if (sazumi_ctx.uid) return
  try {
    const targets = await (await fetch(sazumi_cdp_url || "http://127.0.0.1:9444/json")).json()
    const page = targets.find((t) => t.type === "page" && t.url && t.url.includes("snapchat.com"))
    if (!page) return
    const cdp = new globalThis.WebSocket(page.webSocketDebuggerUrl)
    await new Promise((res, rej) => {
      cdp.addEventListener("open", res, { once: true })
      cdp.addEventListener("error", rej, { once: true })
    })
    const expr = `(() => { const a = window.webpackChunk_snapchat_web_calling_app; let r = null; a.push([[Symbol("s")], {}, (x) => { r = x }]); a.pop(); return String(r(68047).M.getState().auth.userId || "") })()`
    const uid = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { try { cdp.close() } catch {}; reject(new Error("uid timeout")) }, 5000)
      cdp.addEventListener("message", (ev) => {
        const m = JSON.parse(String(ev.data))
        if (m.id === 1) { clearTimeout(timer); cdp.close(); resolve(m.result && m.result.result ? String(m.result.result.value || "") : "") }
      })
      cdp.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, returnByValue: true } }))
    })
    if (uid) {
      sazumi_ctx.uid = uid
      sazumi_ctx.uidBytes = sazumi_uuid_bytes(uid)
    }
  } catch {}
}

async function sazumi_rpc(method, payload, retried = false) {
  const res = await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/grpc", {
    method: "POST",
    headers: {
      "x-sazumi-target": "https://web.snapchat.com/messagingcoreservice.MessagingCoreService/" + method,
      "content-type": "application/grpc-web+proto",
      "mcs-cof-ids-bin": sazumi_cof
    },
    body: sazumi_frame_grpc(payload)
  })
  const raw = new Uint8Array(await res.arrayBuffer())
  const parsed = sazumi_parse_grpc(raw, res.headers)
  if (!retried && (res.status === 401 || res.status === 403 || parsed.status === 16)) {
    await sazumi_refresh_token()
    return sazumi_rpc(method, payload, true)
  }
  return { http: res.status, ...parsed }
}

async function sazumi_delta_sync(startVer) {
  if (!sazumi_ctx.uidBytes) throw new Error("SNAP_USER_ID missing")
  const req = sazumi_concat([
    startVer > 0n ? sazumi_pb_varint(1, startVer) : new Uint8Array(0),
    sazumi_pb_uuid(2, sazumi_ctx.convBytes),
    sazumi_pb_uuid(4, sazumi_ctx.uidBytes),
    sazumi_pb_varint(7, 1)
  ])
  const r = await sazumi_rpc("DeltaSync", req)
  if (r.http !== 200 || r.status !== 0 || !r.msg) {
    throw new Error("deltasync status " + r.http + "/" + r.status + " " + r.err)
  }
  return sazumi_parse_deltasync(r.msg)
}

async function sazumi_send_text(convVersion, text) {
  const rand64 = new DataView(crypto.randomBytes(8).buffer).getBigUint64(0) & ((1n << 62n) - 1n)
  const attempt = new Uint8Array(crypto.randomBytes(16))
  const tb = new TextEncoder().encode(text)
  const contentBytes = sazumi_pb_bytes(2, sazumi_pb_bytes(1, tb))
  const envelope = sazumi_concat([
    sazumi_pb_varint(2, 1),
    sazumi_pb_bytes(4, contentBytes),
    sazumi_pb_varint(7, 2)
  ])
  const convDest = sazumi_concat([
    sazumi_pb_uuid(1, sazumi_ctx.convBytes),
    sazumi_pb_varint(2, convVersion)
  ])
  const req = sazumi_concat([
    sazumi_pb_uuid(1, sazumi_ctx.uidBytes),
    sazumi_pb_varint(2, rand64),
    sazumi_pb_bytes(3, sazumi_pb_bytes(1, convDest)),
    sazumi_pb_bytes(4, envelope),
    sazumi_pb_bytes(8, sazumi_pb_uuid(1, attempt))
  ])
  return sazumi_rpc("CreateContentMessage", req)
}

async function sazumi_ask_inner(q) {
  if (!sazumi_ctx.ready || Date.now() - sazumi_ctx.refreshedAt > sazumi_refresh_ms) {
    await sazumi_refresh_token()
  }
  if (sazumi_ctx.convVersion === 0n) {
    const init = await sazumi_delta_sync(0n)
    sazumi_ctx.convVersion = init.version
    sazumi_ctx.lastMid = init.messages.reduce((a, m) => Math.max(a, m.mid), 0)
  }
  const baseMid = sazumi_ctx.lastMid
  let sendRes = await sazumi_send_text(sazumi_ctx.convVersion, q)
  if (sendRes.http !== 200 || sendRes.status !== 0) {
    const init = await sazumi_delta_sync(0n)
    sazumi_ctx.convVersion = init.version
    sazumi_ctx.lastMid = init.messages.reduce((a, m) => Math.max(a, m.mid), 0)
    sendRes = await sazumi_send_text(sazumi_ctx.convVersion, q)
    if (sendRes.http !== 200 || sendRes.status !== 0) {
      throw new Error("send failed " + sendRes.http + "/" + sendRes.status + " " + sendRes.err)
    }
  }
  let pollVer = sazumi_ctx.convVersion
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 150))
    const d = await sazumi_delta_sync(pollVer)
    if (d.version > pollVer) pollVer = d.version
    for (const m of d.messages) {
      if (m.mid > sazumi_ctx.lastMid) sazumi_ctx.lastMid = m.mid
    }
    const aiMsg = d.messages.find((m) => m.mid > baseMid && m.sender === sazumi_myai_uid && m.text)
    if (aiMsg) {
      sazumi_ctx.convVersion = pollVer
      return aiMsg.text
    }
  }
  sazumi_ctx.convVersion = pollVer
  throw new Error("reply timeout")
}

function sazumi_enqueue_ask(q) {
  const job = sazumi_ctx.queue.then(() => sazumi_ask_inner(q))
  sazumi_ctx.queue = job.catch(() => {})
  return job
}

function sazumi_parse_query(urlStr) {
  const u = new URL(urlStr, "http://127.0.0.1")
  if (u.pathname === "/status") return { route: "status", q: "" }
  const qp = u.searchParams.get("q")
  if (qp !== null) return { route: "ask", q: qp.trim() }
  if (u.pathname.startsWith("/q=")) {
    return { route: "ask", q: decodeURIComponent(u.pathname.slice(3)).trim() }
  }
  return { route: "unknown", q: "" }
}

function sazumi_send_json(res, code, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body) })
  res.end(body)
}

async function sazumi_handle_http(req, res) {
  const { route, q } = sazumi_parse_query(req.url || "/")
  if (route === "status") {
    return sazumi_send_json(res, 200, {
      status: sazumi_ctx.ready ? "ready" : "initializing",
      mode: "node_grpc_cffi",
      token_source: sazumi_ctx.tokenSource,
      credential_source: sazumi_ctx.credSource,
      port: sazumi_port,
      bridge_port: sazumi_bridge_port,
      uid_loaded: Boolean(sazumi_ctx.uid),
      token_age_sec: sazumi_ctx.refreshedAt ? Math.round((Date.now() - sazumi_ctx.refreshedAt) / 1000) : null,
      conv_version: String(sazumi_ctx.convVersion),
      node_rss_mb: Math.round(process.memoryUsage().rss / 1048576 * 10) / 10
    })
  }
  if (route === "ask") {
    if (!q) return sazumi_send_json(res, 400, { status: false, error: "empty query" })
    const t0 = performance.now()
    try {
      const reply = await sazumi_enqueue_ask(q)
      return sazumi_send_json(res, 200, { status: true, q, reply, ms: Math.round(performance.now() - t0) })
    } catch (e) {
      return sazumi_send_json(res, 500, { status: false, q, error: String(e && e.message ? e.message : e) })
    }
  }
  return sazumi_send_json(res, 404, { status: false, error: "not found" })
}

function sazumi_cleanup() {
  if (sazumi_ctx.bridgeProc && !sazumi_ctx.bridgeProc.killed) {
    try { sazumi_ctx.bridgeProc.kill("SIGTERM") } catch {}
  }
}

async function sazumi_boot() {
  process.on("SIGINT", () => { sazumi_cleanup(); process.exit(0) })
  process.on("SIGTERM", () => { sazumi_cleanup(); process.exit(0) })
  process.on("exit", sazumi_cleanup)
  await sazumi_start_bridge()
  await sazumi_refresh_token()
  const init = await sazumi_delta_sync(0n)
  sazumi_ctx.convVersion = init.version
  sazumi_ctx.lastMid = init.messages.reduce((a, m) => Math.max(a, m.mid), 0)
  setInterval(() => { sazumi_refresh_token().catch(() => {}) }, sazumi_refresh_ms).unref()
  const server = http.createServer(sazumi_handle_http)
  server.listen(sazumi_port, "0.0.0.0", () => {
    console.log("READY", JSON.stringify({ port: sazumi_port, bridge_port: sazumi_bridge_port, token_source: sazumi_ctx.tokenSource, cred_source: sazumi_ctx.credSource, conv_version: String(sazumi_ctx.convVersion) }))
  })
}

sazumi_boot().catch((e) => {
  console.error("BOOT_ERR:", e && e.message ? e.message : e)
  sazumi_cleanup()
  process.exit(1)
})
