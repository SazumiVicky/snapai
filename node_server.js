import http from "node:http"
import fs from "node:fs"
import os from "node:os"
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
const sazumi_switch_password = process.env.SWITCH_PASSWORD || crypto.randomBytes(12).toString("base64url")
const sazumi_gate_tokens = new Set()
const sazumi_switch_html = "<!doctype html>\n<html lang=\"id\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>Ganti Akun</title>\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n<link href=\"https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap\" rel=\"stylesheet\">\n<style>\n  :root{\n    --bg:#ffffff;\n    --ink:#121310;\n    --dim:#6c6f66;\n    --line:#e6e6e1;\n    --accent:#121310;\n    --field:#ffffff;\n    --err:#9f2a22;\n  }\n  *{box-sizing:border-box;margin:0;padding:0}\n  html,body{min-height:100%}\n  body{\n    background:var(--bg);\n    color:var(--ink);\n    font-family:\"Space Grotesk\",sans-serif;\n    display:flex;align-items:center;justify-content:center;\n    min-height:100dvh;padding:clamp(16px,5vw,28px);\n    -webkit-font-smoothing:antialiased;\n  }\n  .wrap{width:100%;max-width:480px}\n  .readout{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line);border-radius:14px;overflow:hidden;font-family:\"JetBrains Mono\",monospace;font-size:10.5px;color:var(--dim);margin-bottom:26px}\n  .readout div{padding:10px 10px;border-right:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n  .readout div:last-child{border-right:none}\n  .readout b{color:var(--ink);font-weight:500}\n  .readout .live{color:var(--ink)}\n  .kicker{font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim);margin-bottom:14px}\n  h1{font-size:clamp(32px,9vw,46px);font-weight:600;letter-spacing:-0.04em;line-height:0.96;margin-bottom:14px}\n  .lede{font-size:15px;color:var(--dim);line-height:1.5;margin-bottom:26px}\n  .row{display:flex;align-items:center;gap:14px;border-top:1px solid var(--line);padding:15px 2px}\n  .row .tag{font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim);width:84px;flex:none}\n  .row input{flex:1;min-width:0;border:none;background:transparent;font-family:\"JetBrains Mono\",monospace;font-size:15px;color:var(--ink);outline:none}\n  .row input::placeholder{color:#b7b8b1}\n  .rows{border-bottom:1px solid var(--line)}\n  .captcha-box{margin-top:18px;padding:14px;border:1px solid var(--line);border-radius:14px;display:none}\n  .captcha-box.show{display:block}\n  .captcha-note{font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim);margin-bottom:10px}\n  .btn{display:flex;align-items:center;justify-content:space-between;width:100%;margin-top:22px;background:var(--accent);color:#fff;border:none;border-radius:999px;font-family:\"Space Grotesk\",sans-serif;font-weight:600;font-size:15px;letter-spacing:-0.01em;padding:16px 24px;cursor:pointer}\n  .btn:hover{background:#000}\n  .btn:disabled{opacity:.45;cursor:not-allowed}\n  .btn .r{font-family:\"JetBrains Mono\",monospace;font-weight:500;font-size:13px;opacity:.55}\n  .btn-sub{margin-top:10px;background:#fff;color:var(--ink);border:1px solid var(--line)}\n  .btn-sub:hover{background:#f7f7f4}\n  .msg{margin-top:16px;font-family:\"JetBrains Mono\",monospace;font-size:12px;line-height:1.45;color:var(--dim);min-height:18px}\n  .msg.err{color:var(--err)}\n  .msg.ok{color:var(--ink)}\n  .status{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:18px;padding-top:14px;border-top:1px solid var(--line);font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim)}\n  .status b{color:var(--ink);font-weight:500}\n  .pulse{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ink);margin-right:8px;vertical-align:middle}\n  .hide{display:none}\n  @media (max-width:440px){\n    .readout{grid-template-columns:repeat(2,minmax(0,1fr))}\n    .readout div:nth-child(2){border-right:none}\n    .readout div:nth-child(1),.readout div:nth-child(2){border-bottom:1px solid var(--line)}\n    .row{flex-direction:column;align-items:stretch;gap:6px;padding:13px 2px}\n    .row .tag{width:auto}\n  }\n</style>\n</head>\n<body>\n  <div class=\"wrap\">\n    <div class=\"readout\">\n      <div>host <b id=\"m-host\">snapai</b></div>\n      <div>mem <b id=\"m-mem\">--</b></div>\n      <div>mode <b>cdp</b></div>\n      <div class=\"live\" id=\"m-live\">online</div>\n    </div>\n    <div class=\"kicker\">snapai / my-ai</div>\n    <h1 id=\"page-title\">Akses halaman</h1>\n    <p class=\"lede\" id=\"page-lede\">Masukkan sandi halaman untuk membuka pengaturan akun My AI.</p>\n\n    <form id=\"gate-form\">\n      <div class=\"rows\">\n        <div class=\"row\">\n          <span class=\"tag\">sandi</span>\n          <input id=\"gate-pass\" type=\"password\" autocomplete=\"current-password\" placeholder=\"sandi halaman\" required>\n        </div>\n      </div>\n      <button class=\"btn\" id=\"gate-btn\" type=\"submit\">Buka halaman <span class=\"r\">return</span></button>\n    </form>\n\n    <form id=\"login-form\" class=\"hide\">\n      <div class=\"rows\">\n        <div class=\"row\">\n          <span class=\"tag\">username</span>\n          <input id=\"u-id\" type=\"text\" spellcheck=\"false\" autocomplete=\"username\" placeholder=\"username atau email\" required>\n        </div>\n        <div class=\"row\" id=\"row-pass\">\n          <span class=\"tag\">password</span>\n          <input id=\"u-pass\" type=\"password\" autocomplete=\"current-password\" placeholder=\"kata sandi snapchat\" required>\n        </div>\n        <div class=\"row hide\" id=\"row-code\">\n          <span class=\"tag\" id=\"code-tag\">otp</span>\n          <input id=\"u-code\" type=\"text\" inputmode=\"numeric\" autocomplete=\"one-time-code\" placeholder=\"kode verifikasi\">\n        </div>\n      </div>\n      <div class=\"captcha-box\" id=\"captcha-box\">\n        <div class=\"captcha-note\" id=\"captcha-note\">Selesaikan verifikasi captcha lalu lanjutkan.</div>\n        <div id=\"captcha-mount\"></div>\n      </div>\n      <button class=\"btn\" id=\"login-btn\" type=\"submit\"><span id=\"login-btn-label\">Masuk &amp; simpan sesi</span> <span class=\"r\">return</span></button>\n      <button class=\"btn btn-sub hide\" id=\"reset-btn\" type=\"button\">Ulangi dari awal <span class=\"r\">reset</span></button>\n    </form>\n\n    <div class=\"msg\" id=\"msg\"></div>\n    <div class=\"status\">\n      <span><span class=\"pulse\"></span><span id=\"st-left\">memeriksa status</span></span>\n      <span id=\"st-right\">browser engine</span>\n    </div>\n  </div>\n\n<script>\nconst sazumi_ui = {\n  token: \"\",\n  step: \"login\",\n  polling: false\n}\n\nfunction sazumi_el(id) {\n  return document.getElementById(id)\n}\n\nfunction sazumi_set_msg(text, kind) {\n  const el = sazumi_el(\"msg\")\n  el.textContent = text || \"\"\n  el.className = \"msg\" + (kind ? \" \" + kind : \"\")\n}\n\nfunction sazumi_show_login_view() {\n  sazumi_el(\"gate-form\").classList.add(\"hide\")\n  sazumi_el(\"login-form\").classList.remove(\"hide\")\n  sazumi_el(\"page-title\").textContent = \"Ganti akun\"\n  sazumi_el(\"page-lede\").textContent = \"Masukkan akun Snapchat untuk My AI. Browser engine login ke web Snapchat lalu sesi baru disimpan otomatis.\"\n  sazumi_set_msg(\"\", \"\")\n}\n\nfunction sazumi_reset_flow() {\n  sazumi_ui.step = \"login\"\n  sazumi_ui.polling = false\n  sazumi_el(\"row-code\").classList.add(\"hide\")\n  sazumi_el(\"u-code\").value = \"\"\n  sazumi_el(\"u-id\").disabled = false\n  sazumi_el(\"u-pass\").disabled = false\n  sazumi_el(\"row-pass\").classList.remove(\"hide\")\n  sazumi_el(\"captcha-box\").classList.remove(\"show\")\n  sazumi_el(\"captcha-mount\").textContent = \"\"\n  sazumi_el(\"reset-btn\").classList.add(\"hide\")\n  sazumi_el(\"login-btn\").classList.remove(\"hide\")\n  sazumi_el(\"login-btn-label\").textContent = \"Masuk & simpan sesi\"\n  sazumi_set_msg(\"\", \"\")\n  sazumi_fetch_json(\"/switch/reset\", {})\n}\n\nfunction sazumi_show_code_row(tag, placeholder) {\n  sazumi_el(\"row-code\").classList.remove(\"hide\")\n  sazumi_el(\"code-tag\").textContent = tag\n  sazumi_el(\"u-code\").placeholder = placeholder\n  sazumi_el(\"u-code\").value = \"\"\n  sazumi_el(\"u-code\").focus()\n}\n\nasync function sazumi_fetch_json(url, payload) {\n  const headers = { \"content-type\": \"application/json\" }\n  if (sazumi_ui.token) headers[\"x-sazumi-gate\"] = sazumi_ui.token\n  const res = await fetch(url, {\n    method: payload ? \"POST\" : \"GET\",\n    headers: payload ? headers : (sazumi_ui.token ? { \"x-sazumi-gate\": sazumi_ui.token } : {}),\n    body: payload ? JSON.stringify(payload) : undefined\n  })\n  const data = await res.json().catch(function() { return { state: \"error\", detail: \"respons tidak valid\" } })\n  return { ok: res.ok, status: res.status, data }\n}\n\nasync function sazumi_load_meta() {\n  const r = await sazumi_fetch_json(\"/switch/meta\", null)\n  if (!r.ok) return\n  const d = r.data\n  sazumi_el(\"m-host\").textContent = d.host || \"snapai\"\n  sazumi_el(\"m-mem\").textContent = (d.mem_mb || \"--\") + \"mb\"\n  sazumi_el(\"m-live\").textContent = d.ready ? \"online\" : \"siaga\"\n  sazumi_el(\"st-left\").innerHTML = d.uid_loaded ? \"aktif &middot; <b>terhubung</b>\" : \"belum ada sesi\"\n  sazumi_el(\"st-right\").textContent = d.ready ? \"sesi tersimpan\" : \"menunggu login\"\n  if (d.authed) sazumi_show_login_view()\n}\n\nasync function sazumi_handle_state(d) {\n  const st = d.state\n  if (st === \"pending\") {\n    sazumi_set_msg(d.detail || \"Browser engine sedang memproses login...\", \"\")\n    return false\n  }\n  if (st === \"ok\") {\n    sazumi_ui.step = \"done\"\n    sazumi_set_msg(d.detail || \"Berhasil masuk. Sesi baru tersimpan dan My AI aktif.\", \"ok\")\n    sazumi_el(\"st-left\").innerHTML = \"aktif &middot; <b>akun baru</b>\"\n    sazumi_el(\"st-right\").textContent = \"sesi diperbarui\"\n    sazumi_el(\"row-code\").classList.add(\"hide\")\n    sazumi_el(\"captcha-box\").classList.remove(\"show\")\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn-label\").textContent = \"Selesai\"\n    return true\n  }\n  if (st === \"password\") {\n    sazumi_ui.step = \"password\"\n    sazumi_el(\"u-id\").disabled = true\n    sazumi_el(\"row-pass\").classList.remove(\"hide\")\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn-label\").textContent = \"Kirim password\"\n    sazumi_set_msg(d.detail || \"Masukkan kata sandi Snapchat.\", \"\")\n    sazumi_el(\"u-pass\").focus()\n    return true\n  }\n  if (st === \"otp\" || st === \"tfa\" || st === \"totp\") {\n    sazumi_ui.step = st\n    sazumi_el(\"u-id\").disabled = true\n    sazumi_el(\"u-pass\").disabled = true\n    sazumi_show_code_row(st, \"kode verifikasi\")\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn-label\").textContent = \"Verifikasi kode\"\n    sazumi_set_msg(d.detail || \"Snapchat meminta kode verifikasi. Masukkan kodenya di kolom \" + st + \".\", \"\")\n    return true\n  }\n  if (st === \"captcha\") {\n    sazumi_ui.step = \"captcha\"\n    sazumi_el(\"u-id\").disabled = true\n    sazumi_el(\"u-pass\").disabled = true\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    if (d.input) {\n      sazumi_show_code_row(\"captcha\", \"jawaban captcha\")\n      sazumi_el(\"login-btn\").classList.remove(\"hide\")\n      sazumi_el(\"login-btn-label\").textContent = \"Kirim captcha\"\n      sazumi_set_msg(d.detail || \"Snapchat meminta jawaban captcha.\", \"\")\n    } else {\n      sazumi_el(\"row-code\").classList.add(\"hide\")\n      sazumi_el(\"captcha-box\").classList.add(\"show\")\n      sazumi_el(\"captcha-note\").textContent = \"Captcha interaktif terdeteksi.\"\n      sazumi_el(\"captcha-mount\").textContent = d.detail || \"Captcha ini berupa tantangan gambar/interaktif di browser engine dan tidak bisa diisi lewat kolom teks dari HP. Login akun ini harus diselesaikan langsung di browser engine.\"\n      sazumi_el(\"login-btn\").classList.add(\"hide\")\n      sazumi_set_msg(\"Captcha interaktif tidak bisa diselesaikan dari halaman ini.\", \"err\")\n    }\n    return true\n  }\n  if (st === \"idle\") {\n    return true\n  }\n  sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n  sazumi_el(\"login-btn\").classList.remove(\"hide\")\n  sazumi_set_msg(d.detail || \"Login gagal.\", \"err\")\n  return true\n}\n\nasync function sazumi_poll_state() {\n  if (sazumi_ui.polling) return\n  sazumi_ui.polling = true\n  const started = Date.now()\n  try {\n    while (sazumi_ui.polling && Date.now() - started < 240000) {\n      await new Promise(function(r) { setTimeout(r, 1500) })\n      const r = await sazumi_fetch_json(\"/switch/state\", null)\n      if (r.status === 401) {\n        sazumi_set_msg(\"Akses ditolak, muat ulang halaman.\", \"err\")\n        return\n      }\n      const done = await sazumi_handle_state(r.data)\n      if (done) return\n    }\n    if (sazumi_ui.polling) sazumi_set_msg(\"Waktu tunggu login habis. Coba ulangi dari awal.\", \"err\")\n  } finally {\n    sazumi_ui.polling = false\n  }\n}\n\nasync function sazumi_submit_gate(ev) {\n  ev.preventDefault()\n  const btn = sazumi_el(\"gate-btn\")\n  btn.disabled = true\n  sazumi_set_msg(\"Memeriksa sandi...\", \"\")\n  const r = await sazumi_fetch_json(\"/switch/auth\", { password: sazumi_el(\"gate-pass\").value })\n  btn.disabled = false\n  if (r.ok && r.data.ok) {\n    sazumi_ui.token = r.data.token || \"\"\n    sazumi_show_login_view()\n    return\n  }\n  sazumi_set_msg(r.data.error || \"Sandi salah.\", \"err\")\n}\n\nasync function sazumi_submit_login(ev) {\n  ev.preventDefault()\n  if (sazumi_ui.step === \"done\") return\n  const btn = sazumi_el(\"login-btn\")\n  btn.disabled = true\n  try {\n    let r\n    if (sazumi_ui.step === \"login\") {\n      const identifier = sazumi_el(\"u-id\").value.trim()\n      const password = sazumi_el(\"u-pass\").value\n      if (!identifier || !password) {\n        sazumi_set_msg(\"Isi username dan password.\", \"err\")\n        return\n      }\n      sazumi_set_msg(\"Membuka halaman login Snapchat di browser engine...\", \"\")\n      r = await sazumi_fetch_json(\"/switch/login\", { identifier: identifier, password: password })\n    } else if (sazumi_ui.step === \"password\") {\n      sazumi_set_msg(\"Mengirim password...\", \"\")\n      r = await sazumi_fetch_json(\"/switch/answer\", { field: \"password\", value: sazumi_el(\"u-pass\").value })\n    } else {\n      sazumi_set_msg(\"Mengirim kode...\", \"\")\n      r = await sazumi_fetch_json(\"/switch/answer\", { field: sazumi_ui.step, value: sazumi_el(\"u-code\").value.trim() })\n    }\n    if (r.status === 401) {\n      sazumi_set_msg(\"Akses ditolak, muat ulang halaman.\", \"err\")\n      return\n    }\n    const done = await sazumi_handle_state(r.data)\n    if (!done) {\n      btn.disabled = false\n      await sazumi_poll_state()\n    }\n  } finally {\n    btn.disabled = false\n  }\n}\n\nsazumi_el(\"gate-form\").addEventListener(\"submit\", sazumi_submit_gate)\nsazumi_el(\"login-form\").addEventListener(\"submit\", sazumi_submit_login)\nsazumi_el(\"reset-btn\").addEventListener(\"click\", sazumi_reset_flow)\nsazumi_load_meta()\n</script>\n</body>\n</html>"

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
  if (data.uid) {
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


async function drain() {
  const d = await sazumi_delta_sync(0n)
  if (d.version > sazumi_ctx.convVersion) sazumi_ctx.convVersion = d.version
  for (const m of d.messages) if (m.mid > sazumi_ctx.lastMid) sazumi_ctx.lastMid = m.mid
  sazumi_ctx.prior = d.messages.filter(m => m.sender === sazumi_myai_uid && m.text).map(m => m.text).join("\n")
}

async function collectReply(baseMid, expected) {
  let pollVer = sazumi_ctx.convVersion
  const seen = []
  let lastAt = 0
  let lastCount = 0
  for (let i = 0; i < 80; i++) {
    await new Promise(r => setTimeout(r, 250))
    const d = await sazumi_delta_sync(pollVer)
    if (d.version > pollVer) pollVer = d.version
    for (const m of d.messages) {
      if (m.mid > sazumi_ctx.lastMid) sazumi_ctx.lastMid = m.mid
      if (m.mid > baseMid && !seen.some(item => item.mid === m.mid)) seen.push(m)
    }
    const ours = seen.filter(m => m.sender !== sazumi_myai_uid)
    if (ours.length < expected) continue
    const sentMid = Math.max(...ours.map(m => m.mid))
    let replies = seen.filter(m => m.sender === sazumi_myai_uid && m.text && m.mid > sentMid).sort((a, b) => a.mid - b.mid)
    if (replies.length > 1) {
      const prior = (sazumi_ctx.prior || "").toLowerCase()
      const question = seen.filter(m => m.sender !== sazumi_myai_uid && m.text).map(m => m.text).join(" ").toLowerCase()
      const stale = reply => (reply.text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).some(word => prior.includes(word) && !question.includes(word) && replies.some(other => other !== reply && !other.text.toLowerCase().includes(word)))
      const kept = replies.filter(reply => !stale(reply))
      if (kept.length) replies = kept
    }
    const indonesian = replies.filter(reply => !/[ăâêôơưđĂÂÊÔƠƯĐ]/.test(reply.text))
    if (indonesian.length) replies = indonesian
    if (replies.length !== lastCount) {
      lastCount = replies.length
      lastAt = Date.now()
    }
    if (replies.length && Date.now() - lastAt > 2500) {
      sazumi_ctx.convVersion = pollVer
      return replies.at(-1).text
    }
  }
  sazumi_ctx.convVersion = pollVer
  throw new Error("reply timeout")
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
  await drain()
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
  return collectReply(baseMid, 1)
}

function withLanguage(q) {
  const note = "Jawab dalam bahasa Indonesia, termasuk jika isi gambar atau pesan berbahasa lain."
  return q ? `${q}\n${note}` : note
}

const vietnamese = /[ăâêôơưđĂÂÊÔƠƯĐ]|\b(chào|bạn|hình ảnh|không|được|của)\b/i

async function indonesian(reply) {
  const foreign = vietnamese.test(reply) || /\b(the|and|you|your|that|this|with|for)\b/i.test(reply)
  if (!foreign || /^\s*[\[{]/.test(reply)) return reply
  const translated = await sazumi_ask_inner(`Terjemahkan ke bahasa Indonesia. Balas hanya hasil terjemahannya, tanpa penjelasan lain.\n\n${reply}`)
  return translated || reply
}

function sazumi_enqueue_media(q, media) {
  const job = sazumi_ctx.queue.then(async () => indonesian(await mediaAsk(withLanguage(q), media)))
  sazumi_ctx.queue = job.catch(() => {})
  return job
}

function sazumi_enqueue_ask(q) {
  const job = sazumi_ctx.queue.then(async () => indonesian(await sazumi_ask_inner(withLanguage(q))))
  sazumi_ctx.queue = job.catch(() => {})
  return job
}

function sazumi_read_json(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on("data", (c) => {
      total += c.length
      if (total > 65536) {
        reject(new Error("payload too large"))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8")
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        resolve({})
      }
    })
    req.on("error", reject)
  })
}

function sazumi_parse_cookies(req) {
  const out = {}
  const hdr = String(req.headers.cookie || "")
  for (const part of hdr.split(";")) {
    const i = part.indexOf("=")
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim()
  }
  return out
}

function sazumi_is_gate_authed(req) {
  const hdrTok = String(req.headers["x-sazumi-gate"] || "").trim()
  if (hdrTok && sazumi_gate_tokens.has(hdrTok)) return true
  const ck = sazumi_parse_cookies(req)
  if (ck.sazumi_gate && sazumi_gate_tokens.has(ck.sazumi_gate)) return true
  return false
}

function sazumi_check_password(input) {
  const a = Buffer.from(String(input || ""), "utf8")
  const b = Buffer.from(sazumi_switch_password, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}


const sazumi_switch = {
  state: "idle",
  detail: "",
  input: false,
  ws: null,
  seq: 0,
  pending: new Map(),
  browserContextId: "",
  targetId: "",
  sessionId: "",
  password: "",
  startedAt: 0,
  running: false,
  proxyActive: false,
  proxySession: "",
  proxySessions: new Set()
}

function sazumi_switch_view() {
  return { state: sazumi_switch.state, detail: sazumi_switch.detail, input: sazumi_switch.input }
}

function sazumi_switch_set(state, detail, input) {
  sazumi_switch.state = state
  sazumi_switch.detail = detail || ""
  sazumi_switch.input = Boolean(input)
}

function sazumi_sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function sazumi_cdp_origin() {
  const raw = sazumi_cdp_url || "http://127.0.0.1:9333/json"
  return new URL(raw).origin
}

async function sazumi_cdp_connect() {
  if (sazumi_switch.ws && sazumi_switch.ws.readyState === 1) return
  const ver = await (await fetch(sazumi_cdp_origin() + "/json/version")).json()
  const ws = new globalThis.WebSocket(ver.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener("open", res, { once: true })
    ws.addEventListener("error", rej, { once: true })
  })
  ws.addEventListener("message", (ev) => {
    let m
    try { m = JSON.parse(String(ev.data)) } catch { return }
    if (m.id && sazumi_switch.pending.has(m.id)) {
      const p = sazumi_switch.pending.get(m.id)
      sazumi_switch.pending.delete(m.id)
      p(m)
      return
    }
    if (m.method) sazumi_cdp_event(m)
  })
  ws.addEventListener("close", () => {
    if (sazumi_switch.ws === ws) sazumi_switch.ws = null
    for (const p of sazumi_switch.pending.values()) p({ error: { message: "cdp closed" } })
    sazumi_switch.pending.clear()
  })
  sazumi_switch.ws = ws
}

function sazumi_cdp_call(method, params, sessionId, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const ws = sazumi_switch.ws
    if (!ws || ws.readyState !== 1) return reject(new Error("cdp tidak terhubung"))
    const id = ++sazumi_switch.seq
    const timer = setTimeout(() => {
      sazumi_switch.pending.delete(id)
      reject(new Error("cdp timeout " + method))
    }, timeoutMs)
    sazumi_switch.pending.set(id, (m) => {
      clearTimeout(timer)
      if (m.error) reject(new Error(method + ": " + (m.error.message || "error")))
      else resolve(m.result || {})
    })
    ws.send(JSON.stringify({ id, method, params: params || {}, ...(sessionId ? { sessionId } : {}) }))
  })
}


function sazumi_proxy_session_id() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
  let out = ""
  for (let i = 0; i < 8; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

function sazumi_proxy_password() {
  const base = process.env.SWITCH_PROXY_PASS || ""
  if (!sazumi_switch.proxySession) return base
  return base + "_country-ID_session-" + sazumi_switch.proxySession
}

function sazumi_proxy_owns(sessionId) {
  if (!sazumi_switch.proxyActive || !sessionId) return false
  return sessionId === sazumi_switch.sessionId || sazumi_switch.proxySessions.has(sessionId)
}

async function sazumi_proxy_enable_session(sessionId) {
  await sazumi_cdp_call("Fetch.enable", { handleAuthRequests: true, patterns: [{ urlPattern: "*" }] }, sessionId)
  try {
    await sazumi_cdp_call("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId)
  } catch {}
}

async function sazumi_proxy_child_ready(sessionId, waiting) {
  try {
    await sazumi_proxy_enable_session(sessionId)
  } catch (e) {
    sazumi_switch_debug("proxy child setup gagal " + String(e && e.message ? e.message : e))
  }
  if (waiting) {
    try { await sazumi_cdp_call("Runtime.runIfWaitingForDebugger", {}, sessionId) } catch {}
  }
}

function sazumi_cdp_event(m) {
  if (!sazumi_switch.proxyActive) return
  const sid = m.sessionId || ""
  if (m.method === "Target.attachedToTarget") {
    const child = m.params && m.params.sessionId
    if (!child) return
    if (!sazumi_proxy_owns(sid)) return
    sazumi_switch.proxySessions.add(child)
    sazumi_proxy_child_ready(child, Boolean(m.params.waitingForDebugger)).catch(() => {})
    return
  }
  if (m.method === "Target.detachedFromTarget") {
    const child = m.params && m.params.sessionId
    if (child) sazumi_switch.proxySessions.delete(child)
    return
  }
  if (!sazumi_proxy_owns(sid)) return
  if (m.method === "Fetch.authRequired") {
    const source = m.params && m.params.authChallenge ? m.params.authChallenge.source : ""
    const requestId = m.params.requestId
    const authChallengeResponse = source === "Proxy"
      ? { response: "ProvideCredentials", username: process.env.SWITCH_PROXY_USER || "", password: sazumi_proxy_password() }
      : { response: "Default" }
    sazumi_cdp_call("Fetch.continueWithAuth", { requestId, authChallengeResponse }, sid).catch((e) => {
      sazumi_switch_debug("proxy auth gagal " + String(e && e.message ? e.message : e))
    })
    return
  }
  if (m.method === "Fetch.requestPaused") {
    sazumi_cdp_call("Fetch.continueRequest", { requestId: m.params.requestId }, sid).catch(() => {})
  }
}

async function sazumi_switch_log_exit_ip() {
  try {
    await sazumi_page_navigate("https://api.ipify.org")
    let ip = ""
    for (let i = 0; i < 12; i++) {
      ip = String(await sazumi_page_eval("document.body ? document.body.innerText : ''") || "").trim()
      if (/^[0-9a-fA-F:.]+$/.test(ip)) break
      await sazumi_sleep(500)
    }
    sazumi_switch_debug("proxy exit_ip=" + ip + " mode=" + (sazumi_switch.proxyActive ? "residential" : "direct") + " sticky=" + (sazumi_switch.proxySession || "none"))
    return ip
  } catch (e) {
    sazumi_switch_debug("proxy exit_ip gagal " + String(e && e.message ? e.message : e))
    return ""
  }
}

async function sazumi_page_eval(expression) {
  const r = await sazumi_cdp_call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sazumi_switch.sessionId)
  if (r.exceptionDetails) throw new Error("eval gagal")
  return r.result ? r.result.value : undefined
}

async function sazumi_page_navigate(url) {
  await sazumi_cdp_call("Page.navigate", { url }, sazumi_switch.sessionId)
  await sazumi_sleep(1500)
}

const sazumi_inspect_expr = String.raw`(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" }
  const inputs = [...document.querySelectorAll("input,textarea")].filter(vis).map((e) => ({ tag: e.tagName, type: (e.type || "").toLowerCase(), name: e.name || "", id: e.id || "", ac: e.autocomplete || "", max: e.maxLength || -1, ph: e.placeholder || "" }))
  const frames = [...document.querySelectorAll("iframe")].filter(vis).map((f) => ({ src: f.src || "", w: Math.round(f.getBoundingClientRect().width), h: Math.round(f.getBoundingClientRect().height) }))
  const buttons = [...document.querySelectorAll("button")].filter(vis).map((b) => ({ type: b.type || "", text: (b.innerText || "").trim().slice(0, 40), disabled: b.disabled }))
  const alerts = [...document.querySelectorAll('[role="alert"],[aria-live],p[class*="error" i],div[class*="error" i],span[class*="error" i]')].filter(vis).map((e) => (e.innerText || "").trim()).filter(Boolean).slice(0, 5)
  return { url: location.href, text: (document.body ? document.body.innerText : "").slice(0, 3000), inputs, frames, buttons, alerts }
})()`

async function sazumi_page_inspect() {
  for (let i = 0; i < 5; i++) {
    try {
      const v = await sazumi_page_eval(sazumi_inspect_expr)
      if (v && typeof v === "object") return v
    } catch {}
    await sazumi_sleep(800)
  }
  throw new Error("halaman browser engine tidak bisa dibaca")
}

function sazumi_classify(info) {
  const url = String(info.url || "")
  const text = String(info.text || "")
  const low = text.toLowerCase()
  const inputs = info.inputs || []
  const frames = info.frames || []
  const bigCaptcha = frames.find((f) => /arkoselabs|funcaptcha|recaptcha\/(api2|enterprise)\/bframe|hcaptcha.*frame=challenge|captcha/i.test(f.src) && f.w >= 250 && f.h >= 250)
  const anyCaptcha = frames.find((f) => /arkoselabs|funcaptcha|recaptcha|hcaptcha|captcha/i.test(f.src))
  if (/\/v2\/tiv\b/i.test(url) || /Confirm It'?s You/i.test(text)) {
    const email = (text.match(/Email\s+(\S+@\S+)/i) || [])[1] || ""
    return { state: "confirm", input: false, email }
  }
  if (/\/v2\/captcha\b/i.test(url) || /Verifying Your Request/i.test(text) || bigCaptcha || (anyCaptcha && /verify|challenge|robot|captcha|puzzle/i.test(low) && !inputs.some((i) => i.type === "password"))) {
    return { state: "captcha", input: false }
  }
  const codeInputs = inputs.filter((i) => i.type !== "password" && i.type !== "hidden" && i.id !== "username" && i.name !== "accountIdentifier" && (/one-time-code/.test(i.ac) || /code|otp|verif|token|pin/i.test(i.name + " " + i.id + " " + i.ph) || i.type === "tel" || i.type === "number" || (i.max > 0 && i.max <= 8)))
  const codeUrl = /otp|verif|two|2fa|tfa|challenge|code/i.test(url)
  const codeText = /verification code|enter the code|enter code|kode verifikasi|6-digit|six-digit|authentication code|authenticator|one-time|we sent|kami mengirim|masukkan kode/i.test(low)
  if (codeInputs.length && (codeUrl || codeText || /one-time-code/.test(codeInputs[0].ac))) {
    let kind = "otp"
    if (/authenticator|authentication app|totp/i.test(low + " " + url)) kind = "totp"
    else if (/two-factor|2fa|two factor|dua faktor/i.test(low + " " + url)) kind = "tfa"
    return { state: kind, input: true }
  }
  if (/captcha/i.test(low) && !inputs.some((i) => i.type === "password")) {
    const textCaptcha = inputs.find((i) => /captcha/i.test(i.name + i.id + i.ph))
    return { state: "captcha", input: Boolean(textCaptcha) }
  }
  const pw = inputs.find((i) => i.type === "password")
  if (pw) {
    const err = sazumi_error_text(info)
    return { state: "password", input: true, error: err }
  }
  if (/accounts\.snapchat\.com\/v2\/login/.test(url) && inputs.some((i) => i.id === "username" || i.name === "accountIdentifier")) {
    return { state: "username", input: true, error: sazumi_error_text(info) }
  }
  if (/^https:\/\/www\.snapchat\.com\/web/.test(url)) return { state: "logged_in" }
  if (/accounts\.snapchat\.com/.test(url) && /\blog ?out\b|\bkeluar\b/i.test(text) && !/\/v2\/login/.test(url)) return { state: "logged_in" }
  return { state: "unknown" }
}

function sazumi_error_text(info) {
  const pool = [...(info.alerts || []), ...String(info.text || "").split("\n")]
  const hit = pool.find((t) => /incorrect|wrong password|not find|couldn't find|cannot find|no account|does not exist|invalid|too many|try again later|locked|disabled|salah|tidak ditemukan|coba lagi/i.test(t) && t.length < 220)
  return hit ? hit.trim() : ""
}
function sazumi_switch_debug(line) {
  try { fs.appendFileSync("/tmp/switch_debug.log", new Date().toISOString() + " " + line + "\n") } catch {}
}

function sazumi_rand(min, max) {
  return Math.round(min + Math.random() * (max - min))
}

async function sazumi_input_prepare() {
  try { await sazumi_cdp_call("Page.bringToFront", {}, sazumi_switch.sessionId) } catch {}
  try { await sazumi_cdp_call("Emulation.setFocusEmulationEnabled", { enabled: true }, sazumi_switch.sessionId) } catch {}
}

async function sazumi_locate(kind, selector) {
  const expr = "(" + sazumi_locate_source.toString() + ")(" + JSON.stringify(kind) + ", " + JSON.stringify(selector || "input") + ")"
  const v = await sazumi_page_eval(expr)
  return Array.isArray(v) && v.length ? v : null
}

function sazumi_locate_source(kind, selector) {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" }
  let els = []
  if (kind === "selector") {
    const el = [...document.querySelectorAll(selector)].find(vis)
    if (el) els = [el]
  } else if (kind === "code") {
    const all = [...document.querySelectorAll("input,textarea")].filter(vis).filter((e) => e.type !== "password" && e.type !== "hidden" && e.id !== "username" && e.name !== "accountIdentifier")
    const boxes = all.filter((e) => e.maxLength === 1)
    if (boxes.length > 1) els = boxes
    else {
      const el = all.find((e) => /one-time-code/.test(e.autocomplete || "") || /code|otp|verif|token|pin|captcha/i.test((e.name || "") + (e.id || "") + (e.placeholder || ""))) || all[0]
      if (el) els = [el]
    }
  } else if (kind === "submit") {
    const label = (el) => (el.innerText || el.value || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim()
    const soft = /next|log in|login|verify|submit|continue|confirm|lanjut|masuk|verifikasi/i
    const exact = /^(next|log in|login|verify|submit|continue|confirm|lanjut|masuk|verifikasi)$/i
    const nodes = [...document.querySelectorAll('button,[role="button"],input[type=submit],input[type=button]')].filter((b) => vis(b) && !b.disabled)
    const b = nodes.find((x) => x.type === "submit") || nodes.find((x) => exact.test(label(x))) || nodes.find((x) => soft.test(label(x)))
    if (b) els = [b]
  }
  if (!els.length) return null
  els[0].scrollIntoView({ block: "center", inline: "center" })
  return els.map((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, max: el.maxLength || -1 }
  })
}

async function sazumi_read_values(kind, selector) {
  const expr = "(" + sazumi_read_source.toString() + ")(" + JSON.stringify(kind) + ", " + JSON.stringify(selector || "input") + ")"
  const v = await sazumi_page_eval(expr)
  return Array.isArray(v) ? v : null
}

function sazumi_read_source(kind, selector) {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  if (kind === "selector") {
    const el = [...document.querySelectorAll(selector)].find(vis)
    return el ? [String(el.value || "")] : null
  }
  const all = [...document.querySelectorAll("input,textarea")].filter(vis).filter((e) => e.type !== "password" && e.type !== "hidden" && e.id !== "username" && e.name !== "accountIdentifier")
  const boxes = all.filter((e) => e.maxLength === 1)
  if (boxes.length > 1) return boxes.map((e) => String(e.value || ""))
  const el = all.find((e) => /one-time-code/.test(e.autocomplete || "") || /code|otp|verif|token|pin|captcha/i.test((e.name || "") + (e.id || "") + (e.placeholder || ""))) || all[0]
  return el ? [String(el.value || "")] : null
}

async function sazumi_mouse_click(x, y) {
  const sid = sazumi_switch.sessionId
  await sazumi_cdp_call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }, sid)
  await sazumi_sleep(sazumi_rand(40, 120))
  await sazumi_cdp_call("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 }, sid)
  await sazumi_sleep(sazumi_rand(50, 110))
  await sazumi_cdp_call("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 }, sid)
}

async function sazumi_press_key(key, code, vk, modifiers, text) {
  const sid = sazumi_switch.sessionId
  const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: modifiers || 0 }
  await sazumi_cdp_call("Input.dispatchKeyEvent", { ...base, type: text ? "keyDown" : "rawKeyDown", ...(text ? { text, unmodifiedText: text } : {}) }, sid)
  await sazumi_sleep(sazumi_rand(30, 80))
  await sazumi_cdp_call("Input.dispatchKeyEvent", { ...base, type: "keyUp" }, sid)
}

async function sazumi_clear_focused() {
  await sazumi_press_key("a", "KeyA", 65, 2)
  await sazumi_sleep(sazumi_rand(60, 140))
  await sazumi_press_key("Backspace", "Backspace", 8, 0)
}

async function sazumi_type_text(text) {
  const sid = sazumi_switch.sessionId
  for (const ch of Array.from(String(text))) {
    if (ch === "\n" || ch === "\r") continue
    await sazumi_cdp_call("Input.dispatchKeyEvent", { type: "keyDown", key: ch, text: ch, unmodifiedText: ch }, sid)
    await sazumi_cdp_call("Input.dispatchKeyEvent", { type: "keyUp", key: ch }, sid)
    await sazumi_sleep(sazumi_rand(60, 160))
  }
}

function sazumi_values_match(kind, values, value) {
  if (!values) return false
  if (kind === "code" && values.length > 1) return values.join("") === String(value)
  return values.length === 1 && values[0] === String(value)
}

async function sazumi_human_fill(kind, selector, value, label) {
  await sazumi_input_prepare()
  let verified = false
  for (let attempt = 1; attempt <= 2 && !verified; attempt++) {
    const spots = await sazumi_locate(kind, selector)
    if (!spots) {
      sazumi_switch_debug("fill " + label + " attempt=" + attempt + " element=missing")
      return false
    }
    const chars = Array.from(String(value))
    if (kind === "code" && spots.length > 1) {
      for (let i = 0; i < spots.length; i++) {
        await sazumi_mouse_click(spots[i].x, spots[i].y)
        await sazumi_sleep(sazumi_rand(150, 350))
        await sazumi_clear_focused()
        if (i === 0) await sazumi_sleep(sazumi_rand(400, 900))
        if (i < chars.length) await sazumi_type_text(chars[i])
      }
    } else {
      await sazumi_mouse_click(spots[0].x, spots[0].y)
      await sazumi_sleep(sazumi_rand(400, 900))
      await sazumi_clear_focused()
      await sazumi_sleep(sazumi_rand(80, 200))
      await sazumi_type_text(value)
    }
    await sazumi_sleep(sazumi_rand(150, 300))
    const values = await sazumi_read_values(kind, selector)
    verified = sazumi_values_match(kind, values, value)
    sazumi_switch_debug("fill " + label + " attempt=" + attempt + " method=mouse+dispatchKeyEvent verified=" + verified + " fields=" + (values ? values.length : 0) + " length=" + (values ? values.join("").length : 0) + " expected_length=" + chars.length)
  }
  return verified
}

async function sazumi_fill_selector(selector, value) {
  return sazumi_human_fill("selector", selector, value, selector.split(",")[0].replace(/[^a-z]/gi, "") || "field")
}

async function sazumi_fill_code(value) {
  return sazumi_human_fill("code", "", value, "code")
}

function submitClickSource() {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" }
  const label = (el) => (el.innerText || el.value || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim()
  const soft = /next|log in|login|verify|submit|continue|confirm|lanjut|masuk|verifikasi/i
  const exact = /^(next|log in|login|verify|submit|continue|confirm|lanjut|masuk|verifikasi)$/i
  const nodes = [...document.querySelectorAll('button,[role="button"],input[type=submit],input[type=button]')].filter((b) => vis(b) && !b.disabled)
  const el = nodes.find((x) => x.type === "submit") || nodes.find((x) => exact.test(label(x))) || nodes.find((x) => soft.test(label(x)))
  if (!el) {
    const form = document.querySelector("form")
    if (form && typeof form.requestSubmit === "function") {
      form.requestSubmit()
      return { method: "form", x: 0, y: 0, text: "" }
    }
    return null
  }
  el.scrollIntoView({ block: "center", inline: "center" })
  const r = el.getBoundingClientRect()
  try { el.focus({ preventScroll: true }) } catch {}
  el.click()
  return { method: "dom", x: r.left + r.width / 2, y: r.top + r.height / 2, text: label(el).slice(0, 40) }
}

async function clickSubmit() {
  await sazumi_sleep(sazumi_rand(400, 900))
  await sazumi_input_prepare()
  const hit = await sazumi_page_eval("(" + submitClickSource.toString() + ")()")
  if (hit && Number(hit.x) > 0 && Number(hit.y) > 0) {
    await sazumi_mouse_click(hit.x, hit.y)
    sazumi_switch_debug("submit method=" + hit.method + " text=" + JSON.stringify(hit.text || "") + " x=" + Math.round(hit.x) + " y=" + Math.round(hit.y))
    return true
  }
  if (hit && hit.method === "form") {
    sazumi_switch_debug("submit method=form")
    return true
  }
  await sazumi_press_key("Enter", "Enter", 13, 0, "\r")
  sazumi_switch_debug("submit method=enter")
  return true
}

async function waitStepChange(prevKey, timeoutMs) {
  const end = Date.now() + timeoutMs
  let last = null
  let stable = 0
  while (Date.now() < end) {
    await sazumi_sleep(800)
    let info
    try { info = await sazumi_page_inspect() } catch { continue }
    const c = sazumi_classify(info)
    const key = c.state + "|" + info.url
    if (key !== prevKey) {
      if (last === key) stable++
      else { last = key; stable = 1 }
      if (stable >= 2 || c.state === "logged_in" || c.state === "captcha" || c.state === "confirm") return { info, c }
    } else if (c.state === "password" && c.error) {
      return { info, c }
    }
  }
  const info = await sazumi_page_inspect()
  return { info, c: sazumi_classify(info) }
}

async function submitAndWait(prevKey, timeoutMs) {
  await clickSubmit()
  const firstBudget = Math.min(7000, Math.max(3500, Math.floor(timeoutMs / 4)))
  const first = await waitStepChange(prevKey, firstBudget)
  if (first.c.state + "|" + first.info.url !== prevKey) return first
  sazumi_switch_debug("submit retry=enter after stuck on " + prevKey)
  const spots = await sazumi_locate("selector", "#username, input[name=accountIdentifier], #password, input[type=password]")
  if (spots) {
    await sazumi_mouse_click(spots[0].x, spots[0].y)
    await sazumi_sleep(sazumi_rand(120, 280))
  }
  await sazumi_press_key("Enter", "Enter", 13, 0, "\r")
  const left = Math.max(8000, timeoutMs - firstBudget)
  return waitStepChange(prevKey, left)
}

async function sazumi_click_submit() {
  return clickSubmit()
}

async function sazumi_wait_change(prevKey, timeoutMs) {
  return waitStepChange(prevKey, timeoutMs)
}

async function sazumi_switch_dispose() {
  if (sazumi_switch.browserContextId && sazumi_switch.ws) {
    try { await sazumi_cdp_call("Target.disposeBrowserContext", { browserContextId: sazumi_switch.browserContextId }) } catch {}
  }
  sazumi_switch.browserContextId = ""
  sazumi_switch.targetId = ""
  sazumi_switch.sessionId = ""
  sazumi_switch.password = ""
  sazumi_switch.proxyActive = false
  sazumi_switch.proxySession = ""
  sazumi_switch.proxySessions = new Set()
}

async function sazumi_switch_prepare_context() {
  await sazumi_switch_dispose()
  await sazumi_cdp_connect()
  const proxyHost = String(process.env.SWITCH_PROXY_HOST || "").trim()
  const proxyPort = String(process.env.SWITCH_PROXY_PORT || "").trim()
  const proxyUser = String(process.env.SWITCH_PROXY_USER || "").trim()
  const proxyPass = String(process.env.SWITCH_PROXY_PASS || "")
  const useProxy = Boolean(proxyHost && proxyPort && proxyUser && proxyPass)
  const ctxParams = { disposeOnDetach: false }
  if (useProxy) {
    ctxParams.proxyServer = "http://" + proxyHost + ":" + proxyPort
    sazumi_switch.proxySession = sazumi_proxy_session_id()
    sazumi_switch.proxyActive = true
  }
  const ctx = await sazumi_cdp_call("Target.createBrowserContext", ctxParams)
  sazumi_switch.browserContextId = ctx.browserContextId
  const tgt = await sazumi_cdp_call("Target.createTarget", { url: "about:blank", browserContextId: ctx.browserContextId })
  sazumi_switch.targetId = tgt.targetId
  const att = await sazumi_cdp_call("Target.attachToTarget", { targetId: tgt.targetId, flatten: true })
  sazumi_switch.sessionId = att.sessionId
  sazumi_switch.proxySessions.add(att.sessionId)
  await sazumi_cdp_call("Page.enable", {}, sazumi_switch.sessionId)
  if (useProxy) {
    await sazumi_proxy_enable_session(sazumi_switch.sessionId)
    sazumi_switch_debug("proxy aktif server=http://" + proxyHost + ":" + proxyPort + " sticky=" + sazumi_switch.proxySession + " format=password_country-ID_session")
  } else {
    sazumi_switch_debug("proxy nonaktif konteks login langsung")
  }
  await sazumi_switch_log_exit_ip()
}

async function sazumi_switch_open() {
  await sazumi_switch_prepare_context()
  await sazumi_page_navigate("https://accounts.snapchat.com/v2/login")
  for (let i = 0; i < 15; i++) {
    const info = await sazumi_page_inspect()
    if ((info.inputs || []).some((x) => x.id === "username" || x.name === "accountIdentifier")) return
    await sazumi_sleep(1000)
  }
  throw new Error("kolom username tidak muncul di halaman login Snapchat")
}



async function sazumi_read_app_identity(sessionId) {
  const expr = `(async () => {
    try {
      const a = window.webpackChunk_snapchat_web_calling_app
      let r = null
      a.push([[Symbol("s")], {}, (x) => { r = x }])
      a.pop()
      const st = r(68047).M.getState()
      const convs = (st.messaging && st.messaging.conversations) || {}
      let conv = ""
      for (const id of Object.keys(convs)) {
        const c = convs[id] && convs[id].conversation
        const parts = (c && c.participants) || []
        if (parts.some((p) => p && p.participantId && p.participantId.str === "b42f1f70-5a8b-4c53-8c25-34e7ec9e6781")) { conv = id; break }
      }
      return { uid: String((st.auth && st.auth.userId) || ""), url: location.href, conv }
    } catch (e) {
      return { uid: "", url: location.href }
    }
  })()`
  let last = { uid: "", url: "" }
  for (let i = 0; i < 20; i++) {
    try {
      const r = await sazumi_cdp_call("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sessionId)
      const v = r.result && r.result.value
      if (v) last = v
      if (v && v.uid && v.conv) return v
    } catch {}
    await sazumi_sleep(1500)
  }
  return last
}

function sazumi_write_env_file(envPath, updates) {
  const lines = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8").split(/\r?\n/) : []
  const seen = new Set()
  const out = []
  for (const line of lines) {
    const i = line.indexOf("=")
    if (i > 0 && !line.trim().startsWith("#")) {
      const key = line.slice(0, i).trim()
      if (Object.prototype.hasOwnProperty.call(updates, key)) {
        out.push(key + "=" + updates[key])
        seen.add(key)
        continue
      }
    }
    out.push(line)
  }
  for (const [k, v] of Object.entries(updates)) {
    if (!seen.has(k)) out.push(k + "=" + v)
  }
  while (out.length && out[out.length - 1] === "") out.pop()
  fs.writeFileSync(envPath, out.join("\n") + "\n", { mode: 0o600 })
  try { fs.chmodSync(envPath, 0o600) } catch {}
}

function sazumi_write_env(updates) {
  sazumi_write_env_file(path.join(sazumi_dir, ".env"), updates)
  for (const [k, v] of Object.entries(updates)) process.env[k] = String(v)
}

function sazumi_sync_botgua_env(updates) {
  const envPath = "/workspace/botgua/.env"
  if (!fs.existsSync(envPath)) return
  const picked = {}
  for (const key of ["SNAP_SESSION_B64", "SNAP_USER_ID", "SNAP_MYAI_CONV"]) {
    if (updates[key]) picked[key] = updates[key]
  }
  if (Object.keys(picked).length) sazumi_write_env_file(envPath, picked)
}

function sazumi_schedule_restart() {
  const script = [
    "sleep 3",
    "for pid in $(ps -eo pid=,args= | awk '($2 ~ /(^|\\/)python3$/ && $3 ~ /sazumi_cffi_bridge\\.py$/) || ($2 ~ /(^|\\/)node$/ && $3 == \"node_server.js\") {print $1}'); do kill \"$pid\" 2>/dev/null; done",
    "sleep 2",
    "cd " + JSON.stringify(sazumi_dir),
    "set -a",
    ". ./.env",
    "set +a",
    "nohup uv run --with curl_cffi --with aiohttp --with cryptography python3 sazumi_cffi_bridge.py >> /tmp/bridge.log 2>&1 &",
    "sleep 3",
    "nohup node node_server.js >> /tmp/node_server.log 2>&1 &"
  ].join("\n")
  const child = spawn("bash", ["-c", script], { detached: true, stdio: "ignore" })
  child.unref()
}
async function sazumi_read_page_token(sessionId) {
  const expr = `(() => Promise.resolve((() => {
    const a = window.webpackChunk_snapchat_web_calling_app
    let r = null
    a.push([[Symbol("s")], {}, (x) => { r = x }])
    a.pop()
    return Promise.resolve(r(85997).c()).then((tok) => String(tok || ""))
  })()))()`
  try {
    const r = await sazumi_cdp_call("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, sessionId)
    return String((r.result && r.result.value) || "")
  } catch {
    return ""
  }
}

async function sazumi_close_snapchat_pages() {
  try {
    const targets = await (await fetch(sazumi_cdp_origin() + "/json")).json()
    for (const t of targets) {
      if (t.type === "page" && /snapchat\.com/.test(t.url || "")) {
        try { await sazumi_cdp_call("Target.closeTarget", { targetId: t.id }) } catch {}
      }
    }
  } catch {}
}

function sazumi_cookie_jar(cookies) {
  const jar = {}
  const rank = {}
  for (const c of cookies) {
    if (!/snapchat\.com/.test(c.domain) || !c.value) continue
    const key = c.domain + "\n" + c.name
    const score = (c.path || "/") === "/" ? 2 : 1
    if (rank[key] && rank[key] > score) continue
    jar[c.domain] = jar[c.domain] || {}
    jar[c.domain][c.name] = c.value
    rank[key] = score
  }
  return jar
}

async function sazumi_settle_cookies() {
  let info = await sazumi_page_inspect()
  if (!/^https:\/\/www\.snapchat\.com\/web/.test(info.url)) {
    await sazumi_page_navigate("https://www.snapchat.com/web/")
  }
  let last = ""
  let stable = 0
  let cookies = []
  for (let i = 0; i < 20; i++) {
    await sazumi_sleep(1000)
    try { info = await sazumi_page_inspect() } catch { continue }
    cookies = (await sazumi_cdp_call("Storage.getCookies", { browserContextId: sazumi_switch.browserContextId })).cookies || []
    const auth = cookies.filter((c) => c.name === "__Host-sc-a-auth-session" && c.value).map((c) => c.value).join("|")
    const ready = /^https:\/\/www\.snapchat\.com\/web/.test(info.url) && Boolean(auth)
    if (ready && auth === last) stable++
    else stable = 0
    last = auth
    if (stable >= 3) return cookies
  }
  return cookies
}

async function sazumi_switch_finish() {
  sazumi_switch_set("pending", "Login berhasil, mengambil sesi dari browser engine...")
  const cookies = await sazumi_settle_cookies()
  const ident = await sazumi_read_app_identity(sazumi_switch.sessionId)
  const cdpTok = await sazumi_read_page_token(sazumi_switch.sessionId)
  const jar = sazumi_cookie_jar(cookies)
  const hasScAt = Object.values(jar).some((m) => m.sc_at)
  const hasAuth = Object.values(jar).some((m) => m["__Host-sc-a-auth-session"])
  if (!hasScAt || !hasAuth) {
    await sazumi_switch_dispose()
    sazumi_switch_set("error", "Login terlihat berhasil tetapi cookie sesi (sc_at / auth-session) tidak ditemukan.")
    return
  }
  const uid = ident.uid || ""
  if (!uid) {
    await sazumi_switch_dispose()
    sazumi_switch_set("error", "Login berhasil tetapi userId akun tidak bisa dibaca dari web app.")
    return
  }
  const conv = String(ident.conv || "")
  const session = { uid, cookies: jar }
  if (cdpTok) session.tok = cdpTok
  const updates = { SNAP_SESSION_B64: Buffer.from(JSON.stringify(session), "utf8").toString("base64"), SNAP_USER_ID: uid }
  if (conv) updates.SNAP_MYAI_CONV = conv
  sazumi_write_env(updates)
  sazumi_sync_botgua_env(updates)
  await sazumi_switch_dispose()
  await sazumi_close_snapchat_pages()
  let refreshed = false
  try {
    const res = await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/refresh_browserless", { method: "POST" })
    const data = await res.json().catch(() => ({}))
    refreshed = Boolean(res.ok && data.ok)
  } catch {}
  if (!refreshed && cdpTok) {
    try {
      await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/config", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tok: cdpTok, uid, persist: true })
      })
    } catch {}
  }
  const saved = {}
  for (const key of ["SNAP_SESSION_B64", "SNAP_USER_ID", "SNAP_MYAI_CONV"]) {
    if (process.env[key]) saved[key] = process.env[key]
  }
  try {
    const envPath = path.join(sazumi_dir, ".env")
    const values = parseEnv(fs.readFileSync(envPath, "utf8"))
    if (values.SNAP_SESSION_B64) saved.SNAP_SESSION_B64 = values.SNAP_SESSION_B64
  } catch {}
  sazumi_sync_botgua_env(saved)
  sazumi_ctx.uid = uid
  sazumi_ctx.uidBytes = sazumi_uuid_bytes(uid)
  sazumi_ctx.convVersion = 0n
  sazumi_ctx.lastMid = 0
  sazumi_switch_set("ok", "Berhasil masuk. Sesi akun baru tersimpan, bridge dan server My AI dimulai ulang otomatis." + (conv ? "" : " ID percakapan My AI tidak ditemukan di web app, nilai SNAP_MYAI_CONV lama tetap dipakai."))
  sazumi_schedule_restart()
}

async function waitLeave(states, timeoutMs) {
  const leave = new Set(Array.isArray(states) ? states : [states])
  const end = Date.now() + timeoutMs
  let last = ""
  while (Date.now() < end && sazumi_switch.sessionId) {
    await sazumi_sleep(2500)
    let info
    try { info = await sazumi_page_inspect() } catch { continue }
    const c = sazumi_classify(info)
    if (leave.has(c.state)) { last = ""; continue }
    if (c.state === "logged_in" || last === c.state) return { info, c }
    last = c.state
  }
  return null
}

async function waitCaptcha(timeoutMs) {
  return waitLeave("captcha", timeoutMs)
}

async function waitConfirm(timeoutMs) {
  return waitLeave("confirm", timeoutMs)
}

async function sazumi_switch_advance(result) {
  const c = result.c
  const info = result.info
  try { fs.appendFileSync("/tmp/switch_debug.log", new Date().toISOString()+" state="+c.state+" err="+(c.error||"")+" url="+(info.url||"")+" inputs="+JSON.stringify((info.inputs||[]).map(x=>x.id||x.name||x.type))+" text="+JSON.stringify(String(info.text||"").replace(/\s+/g," ").slice(0,500))+"\n") } catch {}
  if (c.state === "logged_in") {
    await sazumi_switch_finish()
    return
  }
  if (c.state === "password") {
    if (c.error) {
      sazumi_switch_set("error", "Snapchat menolak login: " + c.error)
      return
    }
    if (sazumi_switch.password) {
      const pw = sazumi_switch.password
      sazumi_switch.password = ""
      const ok = await sazumi_fill_selector("#password, input[type=password]", pw)
      if (!ok) {
        sazumi_switch_set("password", "Kolom password tidak bisa diisi otomatis, masukkan password lagi.")
        return
      }
      const before = "password|" + info.url
      const next = await submitAndWait(before, 30000)
      if (next.c.state === "password") {
        const err = sazumi_error_text(next.info)
        if (err) {
          sazumi_switch_set("error", "Snapchat menolak login: " + err)
          return
        }
        sazumi_switch_set("password", "Snapchat masih meminta password. Periksa password lalu kirim ulang.")
        return
      }
      await sazumi_switch_advance(next)
      return
    }
    sazumi_switch_set("password", "Masukkan kata sandi Snapchat.")
    return
  }
  if (c.state === "otp" || c.state === "tfa" || c.state === "totp") {
    sazumi_switch_set(c.state, "Snapchat meminta kode verifikasi. Masukkan kode tersebut.")
    return
  }
  if (c.state === "captcha") {
    if (c.input) {
      sazumi_switch_set("captcha", "Snapchat meminta jawaban captcha.", true)
      return
    }
    sazumi_switch_set("captcha", "Snapchat menampilkan captcha interaktif (tantangan gambar) di browser engine. Jenis ini tidak bisa diisi lewat kolom teks dari HP, jadi login akun ini harus diselesaikan langsung di browser engine. Setelah captcha selesai, login lanjut otomatis.", false)
    const next = await waitCaptcha(300000)
    if (next) await sazumi_switch_advance(next)
    else if (sazumi_switch.sessionId) sazumi_switch_set("error", "Captcha tidak diselesaikan dalam 5 menit. Ulangi login dari awal.")
    return
  }
  if (c.state === "confirm") {
    const mail = c.email ? " ke " + c.email : ""
    sazumi_switch_set("confirm", "Snapchat meminta konfirmasi identitas (Confirm It's You). Buka email" + mail + " lalu ketuk tautan konfirmasi, atau konfirmasi di aplikasi Snapchat di HP. Setelah dikonfirmasi, login lanjut otomatis. Jangan tutup halaman ini.", false)
    const next = await waitConfirm(480000)
    if (next) await sazumi_switch_advance(next)
    else if (sazumi_switch.sessionId) sazumi_switch_set("error", "Konfirmasi identitas belum selesai dalam 8 menit. Ulangi login dari awal.")
    return
  }
  if (c.state === "username") {
    sazumi_switch_set("error", c.error ? "Snapchat menolak username: " + c.error : "Snapchat kembali ke halaman username. Periksa username lalu ulangi.")
    return
  }
  const err = sazumi_error_text(info)
  sazumi_switch_set("error", err ? "Snapchat menolak login: " + err : "Status login tidak dikenali di halaman " + String(info.url || "").split("?")[0] + ". Isi halaman: " + String(info.text || "").split("\n").filter(Boolean).slice(0, 4).join(" / ").slice(0, 200))
}

async function sazumi_switch_start(identifier, password) {
  sazumi_switch.running = true
  sazumi_switch.startedAt = Date.now()
  sazumi_switch_set("pending", "Membuka halaman login Snapchat di browser engine...")
  try {
    await sazumi_switch_open()
    const filled = await sazumi_fill_selector("#username, input[name=accountIdentifier]", identifier)
    if (!filled) throw new Error("username tidak bisa diisi")
    sazumi_switch.password = password
    const info = await sazumi_page_inspect()
    sazumi_switch_set("pending", "Username terkirim, menunggu halaman berikutnya...")
    const next = await submitAndWait("username|" + info.url, 30000)
    await sazumi_switch_advance(next)
  } catch (e) {
    sazumi_switch_set("error", "Gagal menjalankan login di browser engine: " + String(e && e.message ? e.message : e))
  } finally {
    sazumi_switch.password = ""
    sazumi_switch.running = false
  }
}

async function sazumi_switch_answer(field, value) {
  sazumi_switch.running = true
  try {
    if (!sazumi_switch.sessionId) {
      sazumi_switch_set("error", "Tidak ada proses login aktif. Ulangi dari awal.")
      return
    }
    await sazumi_cdp_connect()
    const info = await sazumi_page_inspect()
    const before = sazumi_classify(info).state + "|" + info.url
    if (field === "password") {
      const ok = await sazumi_fill_selector("#password, input[type=password]", value)
      if (!ok) {
        sazumi_switch_set("password", "Kolom password tidak ditemukan di browser engine.")
        return
      }
    } else {
      const ok = await sazumi_fill_code(value)
      if (!ok) {
        sazumi_switch_set(field || "otp", "Kolom kode tidak ditemukan di browser engine.")
        return
      }
    }
    sazumi_switch_set("pending", "Memeriksa jawaban di browser engine...")
    const next = await submitAndWait(before, 30000)
    if (field !== "password" && next.c.state === field) {
      const err = sazumi_error_text(next.info)
      sazumi_switch_set(field, err ? "Kode ditolak: " + err : "Kode belum diterima Snapchat. Periksa lalu kirim ulang.")
      return
    }
    await sazumi_switch_advance(next)
  } catch (e) {
    sazumi_switch_set("error", "Gagal mengirim jawaban: " + String(e && e.message ? e.message : e))
  } finally {
    sazumi_switch.running = false
  }
}

function sazumi_parse_query(urlStr) {
  const u = new URL(urlStr, "http://127.0.0.1")
  if (u.pathname === "/status") return { route: "status", q: "" }
  if (u.pathname === "/switch" || u.pathname === "/switch/") return { route: "switch_page", q: "" }
  if (u.pathname === "/switch/auth") return { route: "switch_auth", q: "" }
  if (u.pathname === "/switch/meta") return { route: "switch_meta", q: "" }
  if (u.pathname === "/switch/login") return { route: "switch_login", q: "" }
  if (u.pathname === "/switch/answer") return { route: "switch_answer", q: "" }
  if (u.pathname === "/switch/state") return { route: "switch_state", q: "" }
  if (u.pathname === "/switch/reset") return { route: "switch_reset", q: "" }
  const qp = u.searchParams.get("q")
  if (qp !== null) return { route: "ask", q: qp.trim() }
  if (u.pathname.startsWith("/q=")) {
    return { route: "ask", q: decodeURIComponent(u.pathname.slice(3)).trim() }
  }
  return { route: "unknown", q: "" }
}

function sazumi_send_json(res, code, obj, extraHeaders) {
  const body = JSON.stringify(obj)
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body), ...(extraHeaders || {}) })
  res.end(body)
}

function sazumi_send_html(res, code, html) {
  res.writeHead(code, { "content-type": "text/html; charset=utf-8", "content-length": Buffer.byteLength(html), "cache-control": "no-store" })
  res.end(html)
}


function mediaRpc(payload, retried = false) {
  return fetch("http://127.0.0.1:" + sazumi_bridge_port + "/grpc", {
    method: "POST",
    headers: {
      "x-sazumi-target": "https://web.snapchat.com/snapchat.content.v2.MediaDeliveryService/getUploadLocations",
      "content-type": "application/grpc-web+proto",
      "x-grpc-web": "1"
    },
    body: sazumi_frame_grpc(payload)
  }).then(async res => {
    const parsed = sazumi_parse_grpc(new Uint8Array(await res.arrayBuffer()), res.headers)
    if (!retried && (res.status === 401 || res.status === 403 || parsed.status === 16)) {
      await sazumi_refresh_token()
      return mediaRpc(payload, true)
    }
    return { http: res.status, ...parsed }
  })
}

function mediaField(buf, num) {
  return sazumi_pb_decode(buf).find(f => f.num === num && f.wt === 2)?.bytes
}

async function uploadMedia(data) {
  const req = sazumi_concat([sazumi_pb_varint(2, 1), sazumi_pb_varint(4, 1), sazumi_pb_bytes(7, new Uint8Array([0])), sazumi_pb_varint(16, 1)])
  const r = await mediaRpc(req)
  if (r.http !== 200 || r.status !== 0 || !r.msg) throw new Error("getUploadLocations " + r.http + "/" + r.status + " " + r.err)
  const location = mediaField(r.msg, 1)
  const url = new TextDecoder().decode(mediaField(location, 1))
  const id = new TextEncoder().encode(new URL(url).pathname.split("/").pop())
  const inner = sazumi_concat([sazumi_pb_bytes(2, id), Buffer.from([0x32, 0x01, 0x04, 0x50, 0x04, 0x60, 0x01])])
  const mid = sazumi_concat([sazumi_pb_bytes(3, sazumi_pb_bytes(2, inner)), Buffer.from([0x40, 0x02])])
  const reference = sazumi_pb_bytes(1, mid)
  const iv = crypto.randomBytes(16)
  const key = crypto.randomBytes(32)
  const cipher = crypto.createCipheriv("aes-256-cbc", key, iv)
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  const put = await fetch(url, { method: "PUT", headers: { "content-type": "application/octet-stream" }, body: encrypted })
  if (!put.ok) throw new Error("upload media gagal " + put.status)
  return { reference, key, iv }
}

function imageSize(data) {
  if (data[0] === 0x89 && data[1] === 0x50) return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
  if (data[0] === 0xff && data[1] === 0xd8) {
    let i = 2
    while (i + 9 < data.length) {
      if (data[i] !== 0xff) { i++; continue }
      const marker = data[i + 1]
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: data.readUInt16BE(i + 5), width: data.readUInt16BE(i + 7) }
      i += 2 + data.readUInt16BE(i + 2)
    }
  }
  return { width: 0, height: 0 }
}

function mediaEnvelope({ reference, key, iv }, data) {
  const { width, height } = imageSize(data)
  const b64 = buf => new TextEncoder().encode(buf.toString("base64"))
  const info = sazumi_concat([
    sazumi_pb_bytes(5, sazumi_concat([sazumi_pb_varint(1, width), sazumi_pb_varint(2, height)])),
    sazumi_pb_bytes(18, new Uint8Array(0)),
    sazumi_pb_bytes(4, sazumi_concat([sazumi_pb_bytes(1, b64(key)), sazumi_pb_bytes(2, b64(iv))])),
    sazumi_pb_bytes(19, sazumi_concat([sazumi_pb_bytes(1, key), sazumi_pb_bytes(2, iv)])),
    sazumi_pb_varint(20, 3),
    sazumi_pb_varint(22, 1)
  ])
  const detail = sazumi_concat([
    sazumi_pb_varint(8, 2),
    sazumi_pb_bytes(4, sazumi_concat([sazumi_pb_varint(6, 1), sazumi_pb_bytes(10, new TextEncoder().encode("2")), sazumi_pb_varint(8, 2)])),
    sazumi_pb_bytes(5, sazumi_concat([
      sazumi_pb_bytes(1, sazumi_pb_bytes(1, info)),
      sazumi_pb_bytes(2, sazumi_concat([sazumi_pb_bytes(7, new Uint8Array(0)), sazumi_pb_bytes(9, new Uint8Array(0))]))
    ]))
  ])
  const snap = sazumi_concat([
    sazumi_pb_bytes(3, detail),
    sazumi_pb_bytes(13, new Uint8Array(0)),
    sazumi_pb_bytes(17, sazumi_pb_varint(4, Date.now())),
    sazumi_pb_bytes(22, sazumi_pb_varint(1, 7))
  ])
  return sazumi_concat([
    sazumi_pb_varint(2, 2),
    sazumi_pb_bytes(3, sazumi_pb_bytes(1, new Uint8Array(0))),
    sazumi_pb_bytes(4, sazumi_pb_bytes(3, snap)),
    sazumi_pb_bytes(5, reference),
    sazumi_pb_bytes(6, new Uint8Array(0)),
    sazumi_pb_varint(7, 2)
  ])
}

async function sendEnvelope(envelope) {
  const rand64 = new DataView(crypto.randomBytes(8).buffer).getBigUint64(0) & ((1n << 62n) - 1n)
  const attempt = new Uint8Array(crypto.randomBytes(16))
  const convDest = sazumi_concat([sazumi_pb_uuid(1, sazumi_ctx.convBytes), sazumi_pb_varint(2, sazumi_ctx.convVersion)])
  const req = sazumi_concat([
    sazumi_pb_uuid(1, sazumi_ctx.uidBytes),
    sazumi_pb_varint(2, rand64),
    sazumi_pb_bytes(3, sazumi_pb_bytes(1, convDest)),
    sazumi_pb_bytes(4, envelope),
    sazumi_pb_bytes(8, sazumi_pb_uuid(1, attempt))
  ])
  return sazumi_rpc("CreateContentMessage", req)
}

async function mediaAsk(q, media) {
  if (!sazumi_ctx.ready || Date.now() - sazumi_ctx.refreshedAt > sazumi_refresh_ms) await sazumi_refresh_token()
  if (sazumi_ctx.convVersion === 0n) {
    const init = await sazumi_delta_sync(0n)
    sazumi_ctx.convVersion = init.version
    sazumi_ctx.lastMid = init.messages.reduce((a, m) => Math.max(a, m.mid), 0)
  }
  const uploaded = await uploadMedia(media)
  await drain()
  const baseMid = sazumi_ctx.lastMid
  let sent = await sendEnvelope(mediaEnvelope(uploaded, media))
  if (sent.http !== 200 || sent.status !== 0) {
    const init = await sazumi_delta_sync(0n)
    sazumi_ctx.convVersion = init.version
    sazumi_ctx.lastMid = init.messages.reduce((a, m) => Math.max(a, m.mid), 0)
    sent = await sendEnvelope(mediaEnvelope(uploaded, media))
    if (sent.http !== 200 || sent.status !== 0) throw new Error("kirim media gagal " + sent.http + "/" + sent.status + " " + sent.err)
  }
  if (q) {
    const text = await sazumi_send_text(sazumi_ctx.convVersion, q)
    if (text.http !== 200 || text.status !== 0) throw new Error("kirim teks gagal " + text.http + "/" + text.status)
  }
  return collectReply(baseMid, q ? 2 : 1)
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on("data", c => {
      total += c.length
      if (total > limit) {
        reject(Object.assign(new Error("payload too large"), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

async function readMediaBody(req) {
  const raw = await readBody(req, 25 * 1024 * 1024)
  const type = String(req.headers["content-type"] || "")
  if (type.startsWith("multipart/form-data")) {
    const form = await new Response(raw, { headers: { "content-type": type } }).formData()
    const file = form.get("media")
    return { q: String(form.get("q") || "").trim(), media: file && typeof file !== "string" ? Buffer.from(await file.arrayBuffer()) : null, mime: file?.type || "" }
  }
  if (type.startsWith("text/plain")) return { q: raw.toString("utf8").trim(), media: null }
  const body = JSON.parse(raw.toString("utf8") || "{}")
  const media = typeof body.media === "string" && body.media ? body.media : null
  if (media && /^https?:\/\//.test(media)) {
    const res = await fetch(media)
    if (!res.ok) throw new Error("unduh media gagal " + res.status)
    return { q: String(body.q || "").trim(), media: Buffer.from(await res.arrayBuffer()), mime: body.mime || res.headers.get("content-type") || "" }
  }
  return { q: String(body.q || "").trim(), media: media ? Buffer.from(media.replace(/^data:[^,]*,/, ""), "base64") : null, mime: body.mime || "" }
}

async function sazumi_handle_http(req, res) {
  let { route, q } = sazumi_parse_query(req.url || "/")
  let media = null
  if (req.method === "POST" && (route === "unknown" || route === "ask") && !String(req.url || "").startsWith("/switch")) {
    try {
      const body = await readMediaBody(req)
      q = body.q || q
      media = body.media
    } catch (e) {
      return sazumi_send_json(res, e.status || 400, { status: false, error: String(e.message || e) })
    }
    route = "ask"
  }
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
  if (route === "switch_page" && req.method === "GET") {
    return sazumi_send_html(res, 200, sazumi_switch_html)
  }
  if (route === "switch_meta" && req.method === "GET") {
    return sazumi_send_json(res, 200, {
      host: process.env.SNAP_HOST_LABEL || os.hostname().slice(0, 14) || "snapai",
      mem_mb: Math.round(process.memoryUsage().rss / 1048576),
      ready: sazumi_ctx.ready,
      uid_loaded: Boolean(sazumi_ctx.uid),
      authed: sazumi_is_gate_authed(req)
    })
  }
  if (route === "switch_auth" && req.method === "POST") {
    const body = await sazumi_read_json(req)
    if (!sazumi_check_password(body.password)) {
      return sazumi_send_json(res, 401, { ok: false, error: "Sandi halaman salah." })
    }
    const tok = crypto.randomBytes(24).toString("hex")
    sazumi_gate_tokens.add(tok)
    return sazumi_send_json(res, 200, { ok: true, token: tok }, {
      "set-cookie": "sazumi_gate=" + tok + "; HttpOnly; SameSite=Strict; Path=/switch"
    })
  }
  if (route === "switch_login" && req.method === "POST") {
    if (!sazumi_is_gate_authed(req)) return sazumi_send_json(res, 401, { state: "error", detail: "Akses ditolak." })
    const body = await sazumi_read_json(req)
    const identifier = String(body.identifier || "").trim()
    const password = String(body.password || "")
    if (!identifier) return sazumi_send_json(res, 400, { state: "error", detail: "Username kosong." })
    if (sazumi_switch.running) return sazumi_send_json(res, 200, sazumi_switch_view())
    sazumi_switch_start(identifier, password).catch(() => {})
    return sazumi_send_json(res, 200, { state: "pending", detail: "Membuka halaman login Snapchat di browser engine...", input: false })
  }
  if (route === "switch_answer" && req.method === "POST") {
    if (!sazumi_is_gate_authed(req)) return sazumi_send_json(res, 401, { state: "error", detail: "Akses ditolak." })
    const body = await sazumi_read_json(req)
    const field = String(body.field || "").trim().toLowerCase()
    const value = String(body.value || "")
    if (!value) return sazumi_send_json(res, 400, { state: field || "error", detail: "Isian kosong." })
    if (sazumi_switch.running) return sazumi_send_json(res, 200, sazumi_switch_view())
    sazumi_switch_answer(field, value).catch(() => {})
    return sazumi_send_json(res, 200, { state: "pending", detail: "Mengirim ke browser engine...", input: false })
  }
  if (route === "switch_state" && req.method === "GET") {
    if (!sazumi_is_gate_authed(req)) return sazumi_send_json(res, 401, { state: "error", detail: "Akses ditolak." })
    return sazumi_send_json(res, 200, sazumi_switch_view())
  }
  if (route === "switch_reset" && req.method === "POST") {
    if (!sazumi_is_gate_authed(req)) return sazumi_send_json(res, 401, { state: "error", detail: "Akses ditolak." })
    if (!sazumi_switch.running) {
      try { await sazumi_cdp_connect(); await sazumi_switch_dispose() } catch {}
      sazumi_switch_set("idle", "")
    }
    return sazumi_send_json(res, 200, sazumi_switch_view())
  }
  if (route === "ask" && media) {
    const t0 = performance.now()
    try {
      const reply = await sazumi_enqueue_media(q, media)
      return sazumi_send_json(res, 200, { status: true, q, reply, ms: Math.round(performance.now() - t0) })
    } catch (e) {
      return sazumi_send_json(res, 500, { status: false, q, error: String(e && e.message ? e.message : e) })
    }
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
  try {
    await sazumi_refresh_token()
    const init = await sazumi_delta_sync(0n)
    sazumi_ctx.convVersion = init.version
    sazumi_ctx.lastMid = init.messages.reduce((a, m) => Math.max(a, m.mid), 0)
  } catch (e) {
    console.error("INIT_WARN:", e && e.message ? e.message : e)
  }
  setInterval(() => { sazumi_refresh_token().catch(() => {}) }, sazumi_refresh_ms).unref()
  const server = http.createServer(sazumi_handle_http)
  server.listen(sazumi_port, "0.0.0.0", () => {
    console.log("READY", JSON.stringify({ port: sazumi_port, bridge_port: sazumi_bridge_port, token_source: sazumi_ctx.tokenSource, cred_source: sazumi_ctx.credSource, conv_version: String(sazumi_ctx.convVersion), switch_password: sazumi_switch_password }))
  })
}

sazumi_boot().catch((e) => {
  console.error("BOOT_ERR:", e && e.message ? e.message : e)
  sazumi_cleanup()
  process.exit(1)
})
