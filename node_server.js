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
const sazumi_arkose_key = process.env.ARKOSE_PUBLIC_KEY || ""
const sazumi_arkose_host = process.env.ARKOSE_API_HOST || "https://client-api.arkoselabs.com"
const sazumi_gate_tokens = new Set()
const sazumi_switch_html = "<!doctype html>\n<html lang=\"id\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>Ganti Akun</title>\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n<link href=\"https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap\" rel=\"stylesheet\">\n<style>\n  :root{\n    --bg:#ffffff;\n    --ink:#121310;\n    --dim:#6c6f66;\n    --line:#e6e6e1;\n    --accent:#121310;\n    --field:#ffffff;\n    --err:#9f2a22;\n  }\n  *{box-sizing:border-box;margin:0;padding:0}\n  html,body{min-height:100%}\n  body{\n    background:var(--bg);\n    color:var(--ink);\n    font-family:\"Space Grotesk\",sans-serif;\n    display:flex;align-items:center;justify-content:center;\n    min-height:100dvh;padding:clamp(16px,5vw,28px);\n    -webkit-font-smoothing:antialiased;\n  }\n  .wrap{width:100%;max-width:480px}\n  .readout{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line);border-radius:14px;overflow:hidden;font-family:\"JetBrains Mono\",monospace;font-size:10.5px;color:var(--dim);margin-bottom:26px}\n  .readout div{padding:10px 10px;border-right:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n  .readout div:last-child{border-right:none}\n  .readout b{color:var(--ink);font-weight:500}\n  .readout .live{color:var(--ink)}\n  .kicker{font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim);margin-bottom:14px}\n  h1{font-size:clamp(32px,9vw,46px);font-weight:600;letter-spacing:-0.04em;line-height:0.96;margin-bottom:14px}\n  .lede{font-size:15px;color:var(--dim);line-height:1.5;margin-bottom:26px}\n  .row{display:flex;align-items:center;gap:14px;border-top:1px solid var(--line);padding:15px 2px}\n  .row .tag{font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim);width:84px;flex:none}\n  .row input{flex:1;min-width:0;border:none;background:transparent;font-family:\"JetBrains Mono\",monospace;font-size:15px;color:var(--ink);outline:none}\n  .row input::placeholder{color:#b7b8b1}\n  .rows{border-bottom:1px solid var(--line)}\n  .captcha-box{margin-top:18px;padding:14px;border:1px solid var(--line);border-radius:14px;display:none}\n  .captcha-box.show{display:block}\n  .captcha-note{font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim);margin-bottom:10px}\n  .btn{display:flex;align-items:center;justify-content:space-between;width:100%;margin-top:22px;background:var(--accent);color:#fff;border:none;border-radius:999px;font-family:\"Space Grotesk\",sans-serif;font-weight:600;font-size:15px;letter-spacing:-0.01em;padding:16px 24px;cursor:pointer}\n  .btn:hover{background:#000}\n  .btn:disabled{opacity:.45;cursor:not-allowed}\n  .btn .r{font-family:\"JetBrains Mono\",monospace;font-weight:500;font-size:13px;opacity:.55}\n  .btn-sub{margin-top:10px;background:#fff;color:var(--ink);border:1px solid var(--line)}\n  .btn-sub:hover{background:#f7f7f4}\n  .msg{margin-top:16px;font-family:\"JetBrains Mono\",monospace;font-size:12px;line-height:1.45;color:var(--dim);min-height:18px}\n  .msg.err{color:var(--err)}\n  .msg.ok{color:var(--ink)}\n  .status{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:18px;padding-top:14px;border-top:1px solid var(--line);font-family:\"JetBrains Mono\",monospace;font-size:11px;color:var(--dim)}\n  .status b{color:var(--ink);font-weight:500}\n  .pulse{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ink);margin-right:8px;vertical-align:middle}\n  .hide{display:none}\n  @media (max-width:440px){\n    .readout{grid-template-columns:repeat(2,minmax(0,1fr))}\n    .readout div:nth-child(2){border-right:none}\n    .readout div:nth-child(1),.readout div:nth-child(2){border-bottom:1px solid var(--line)}\n    .row{flex-direction:column;align-items:stretch;gap:6px;padding:13px 2px}\n    .row .tag{width:auto}\n  }\n</style>\n</head>\n<body>\n  <div class=\"wrap\">\n    <div class=\"readout\">\n      <div>host <b id=\"m-host\">snapai</b></div>\n      <div>mem <b id=\"m-mem\">--</b></div>\n      <div>mode <b>http</b></div>\n      <div class=\"live\" id=\"m-live\">online</div>\n    </div>\n    <div class=\"kicker\">snapai / my-ai</div>\n    <h1 id=\"page-title\">Akses halaman</h1>\n    <p class=\"lede\" id=\"page-lede\">Masukkan sandi halaman untuk membuka pengaturan akun My AI.</p>\n\n    <form id=\"gate-form\">\n      <div class=\"rows\">\n        <div class=\"row\">\n          <span class=\"tag\">sandi</span>\n          <input id=\"gate-pass\" type=\"password\" autocomplete=\"current-password\" placeholder=\"sandi halaman\" required>\n        </div>\n      </div>\n      <button class=\"btn\" id=\"gate-btn\" type=\"submit\">Buka halaman <span class=\"r\">return</span></button>\n    </form>\n\n    <form id=\"login-form\" class=\"hide\">\n      <div class=\"rows\">\n        <div class=\"row\">\n          <span class=\"tag\">username</span>\n          <input id=\"u-id\" type=\"text\" spellcheck=\"false\" autocomplete=\"username\" placeholder=\"username atau email\" required>\n        </div>\n        <div class=\"row\" id=\"row-pass\">\n          <span class=\"tag\">password</span>\n          <input id=\"u-pass\" type=\"password\" autocomplete=\"current-password\" placeholder=\"kata sandi snapchat\">\n        </div>\n        <div class=\"row hide\" id=\"row-code\">\n          <span class=\"tag\" id=\"code-tag\">otp</span>\n          <input id=\"u-code\" type=\"text\" inputmode=\"numeric\" autocomplete=\"one-time-code\" placeholder=\"kode verifikasi\">\n        </div>\n      </div>\n      <div class=\"captcha-box\" id=\"captcha-box\">\n        <div class=\"captcha-note\" id=\"captcha-note\">Selesaikan verifikasi captcha lalu lanjutkan.</div>\n        <div id=\"captcha-mount\"></div>\n      </div>\n      <button class=\"btn\" id=\"login-btn\" type=\"submit\"><span id=\"login-btn-label\">Masuk &amp; simpan sesi</span> <span class=\"r\">return</span></button>\n      <button class=\"btn btn-sub hide\" id=\"reset-btn\" type=\"button\">Ulangi dari awal <span class=\"r\">reset</span></button>\n    </form>\n\n    <div class=\"msg\" id=\"msg\"></div>\n    <div class=\"status\">\n      <span><span class=\"pulse\"></span><span id=\"st-left\">memeriksa status</span></span>\n      <span id=\"st-right\">pure http</span>\n    </div>\n  </div>\n\n<script>\nconst sazumi_ui = {\n  token: \"\",\n  loginSessionId: \"\",\n  step: \"login\",\n  arkoseKey: \"\",\n  arkoseHost: \"https://client-api.arkoselabs.com\",\n  arkoseToken: \"\",\n  recaptchaToken: \"\",\n  arkoseLoaded: false,\n  recaptchaLoaded: false\n}\n\nfunction sazumi_el(id) {\n  return document.getElementById(id)\n}\n\nfunction sazumi_set_msg(text, kind) {\n  const el = sazumi_el(\"msg\")\n  el.textContent = text || \"\"\n  el.className = \"msg\" + (kind ? \" \" + kind : \"\")\n}\n\nfunction sazumi_show_login_view() {\n  sazumi_el(\"gate-form\").classList.add(\"hide\")\n  sazumi_el(\"login-form\").classList.remove(\"hide\")\n  sazumi_el(\"page-title\").textContent = \"Ganti akun\"\n  sazumi_el(\"page-lede\").textContent = \"Masukkan akun Snapchat untuk My AI. Server login langsung lewat HTTP dan menyimpan sesi otomatis.\"\n  sazumi_set_msg(\"\", \"\")\n  if (sazumi_ui.arkoseKey) sazumi_mount_arkose()\n}\n\nfunction sazumi_reset_flow() {\n  sazumi_ui.loginSessionId = \"\"\n  sazumi_ui.step = \"login\"\n  sazumi_ui.arkoseToken = \"\"\n  sazumi_ui.recaptchaToken = \"\"\n  sazumi_el(\"row-code\").classList.add(\"hide\")\n  sazumi_el(\"u-code\").value = \"\"\n  sazumi_el(\"u-id\").disabled = false\n  sazumi_el(\"u-pass\").disabled = false\n  sazumi_el(\"reset-btn\").classList.add(\"hide\")\n  sazumi_el(\"login-btn-label\").textContent = \"Masuk & simpan sesi\"\n  if (!sazumi_ui.arkoseKey) sazumi_el(\"captcha-box\").classList.remove(\"show\")\n  sazumi_set_msg(\"\", \"\")\n}\n\nfunction sazumi_mount_arkose() {\n  if (!sazumi_ui.arkoseKey || sazumi_ui.arkoseLoaded) return\n  sazumi_ui.arkoseLoaded = true\n  const box = sazumi_el(\"captcha-box\")\n  box.classList.add(\"show\")\n  sazumi_el(\"captcha-note\").textContent = \"Selesaikan Arkose captcha sebelum menekan tombol masuk.\"\n  window.sazumi_setup_arkose = function(enforcement) {\n    enforcement.setConfig({\n      selector: \"#captcha-mount\",\n      mode: \"inline\",\n      onCompleted: function(res) {\n        sazumi_ui.arkoseToken = res && res.token ? String(res.token) : \"\"\n        sazumi_set_msg(\"Captcha selesai, silakan lanjutkan.\", \"ok\")\n      },\n      onError: function() {\n        sazumi_set_msg(\"Gagal memuat Arkose captcha.\", \"err\")\n      }\n    })\n  }\n  const sc = document.createElement(\"script\")\n  sc.src = sazumi_ui.arkoseHost.replace(/\\/+$/, \"\") + \"/v2/\" + encodeURIComponent(sazumi_ui.arkoseKey) + \"/api.js\"\n  sc.setAttribute(\"data-callback\", \"sazumi_setup_arkose\")\n  sc.async = true\n  document.head.appendChild(sc)\n}\n\nfunction sazumi_mount_recaptcha(siteKey) {\n  const box = sazumi_el(\"captcha-box\")\n  const mount = sazumi_el(\"captcha-mount\")\n  box.classList.add(\"show\")\n  mount.innerHTML = \"\"\n  sazumi_el(\"captcha-note\").textContent = \"Snapchat meminta verifikasi captcha.\"\n  function sazumi_render_rc() {\n    if (!window.grecaptcha) return\n    window.grecaptcha.render(mount, {\n      sitekey: siteKey,\n      callback: function(tok) {\n        sazumi_ui.recaptchaToken = String(tok || \"\")\n        sazumi_set_msg(\"Captcha selesai, klik lanjutkan.\", \"ok\")\n      }\n    })\n  }\n  if (sazumi_ui.recaptchaLoaded && window.grecaptcha) {\n    sazumi_render_rc()\n    return\n  }\n  sazumi_ui.recaptchaLoaded = true\n  window.sazumi_rc_ready = sazumi_render_rc\n  const sc = document.createElement(\"script\")\n  sc.src = \"https://www.google.com/recaptcha/api.js?onload=sazumi_rc_ready&render=explicit\"\n  sc.async = true\n  document.head.appendChild(sc)\n}\n\nasync function sazumi_fetch_json(url, payload) {\n  const headers = { \"content-type\": \"application/json\" }\n  if (sazumi_ui.token) headers[\"x-sazumi-gate\"] = sazumi_ui.token\n  const res = await fetch(url, {\n    method: payload ? \"POST\" : \"GET\",\n    headers: payload ? headers : (sazumi_ui.token ? { \"x-sazumi-gate\": sazumi_ui.token } : {}),\n    body: payload ? JSON.stringify(payload) : undefined\n  })\n  const data = await res.json().catch(function() { return { state: \"error\", detail: \"respons tidak valid\" } })\n  return { ok: res.ok, status: res.status, data }\n}\n\nasync function sazumi_load_meta() {\n  const r = await sazumi_fetch_json(\"/switch/meta\", null)\n  if (!r.ok) return\n  const d = r.data\n  sazumi_el(\"m-host\").textContent = d.host || \"snapai\"\n  sazumi_el(\"m-mem\").textContent = (d.mem_mb || \"--\") + \"mb\"\n  sazumi_el(\"m-live\").textContent = d.ready ? \"online\" : \"siaga\"\n  sazumi_el(\"st-left\").innerHTML = d.uid_loaded ? \"aktif &middot; <b>terhubung</b>\" : \"belum ada sesi\"\n  sazumi_el(\"st-right\").textContent = d.ready ? \"sesi tersimpan\" : \"menunggu login\"\n  sazumi_ui.arkoseKey = d.arkose_public_key || \"\"\n  if (d.arkose_api_host) sazumi_ui.arkoseHost = d.arkose_api_host\n  if (d.authed) sazumi_show_login_view()\n}\n\nasync function sazumi_handle_state(resData) {\n  const st = resData.state\n  if (resData.login_session_id) sazumi_ui.loginSessionId = resData.login_session_id\n  if (st === \"ok\") {\n    sazumi_set_msg(\"Berhasil masuk. Sesi baru tersimpan dan My AI aktif.\", \"ok\")\n    sazumi_el(\"st-left\").innerHTML = \"aktif &middot; <b>akun baru</b>\"\n    sazumi_el(\"st-right\").textContent = \"sesi diperbarui\"\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn-label\").textContent = \"Selesai\"\n    await sazumi_load_meta()\n    return\n  }\n  if (st === \"password\") {\n    const pw = sazumi_el(\"u-pass\").value\n    if (pw && sazumi_ui.step === \"login\") {\n      sazumi_ui.step = \"password\"\n      sazumi_set_msg(\"Mengirim kata sandi...\", \"\")\n      const ans = await sazumi_fetch_json(\"/switch/answer\", {\n        login_session_id: sazumi_ui.loginSessionId,\n        field: \"password\",\n        value: pw\n      })\n      await sazumi_handle_state(ans.data)\n      return\n    }\n    sazumi_ui.step = \"password\"\n    sazumi_el(\"u-id\").disabled = true\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn-label\").textContent = \"Kirim password\"\n    sazumi_set_msg(resData.detail || \"Masukkan kata sandi Snapchat.\", \"\")\n    sazumi_el(\"u-pass\").focus()\n    return\n  }\n  if (st === \"otp\" || st === \"tfa\" || st === \"totp\") {\n    sazumi_ui.step = st\n    sazumi_el(\"u-id\").disabled = true\n    sazumi_el(\"u-pass\").disabled = true\n    sazumi_el(\"row-code\").classList.remove(\"hide\")\n    sazumi_el(\"code-tag\").textContent = st\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn-label\").textContent = \"Verifikasi kode\"\n    sazumi_set_msg(resData.detail || \"Masukkan kode verifikasi yang dikirim Snapchat.\", \"\")\n    sazumi_el(\"u-code\").focus()\n    return\n  }\n  if (st === \"captcha\") {\n    sazumi_ui.step = \"captcha\"\n    sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n    sazumi_el(\"login-btn-label\").textContent = \"Kirim captcha\"\n    const sk = resData.challenge_meta && resData.challenge_meta.site_key ? resData.challenge_meta.site_key : \"\"\n    if (sk) sazumi_mount_recaptcha(sk)\n    sazumi_set_msg(\"Selesaikan captcha lalu tekan tombol kirim.\", \"\")\n    return\n  }\n  sazumi_el(\"reset-btn\").classList.remove(\"hide\")\n  sazumi_set_msg(resData.detail || \"Login gagal.\", \"err\")\n}\n\nasync function sazumi_submit_gate(ev) {\n  ev.preventDefault()\n  const btn = sazumi_el(\"gate-btn\")\n  btn.disabled = true\n  sazumi_set_msg(\"Memeriksa sandi...\", \"\")\n  const r = await sazumi_fetch_json(\"/switch/auth\", { password: sazumi_el(\"gate-pass\").value })\n  btn.disabled = false\n  if (r.ok && r.data.ok) {\n    sazumi_ui.token = r.data.token || \"\"\n    sazumi_show_login_view()\n    return\n  }\n  sazumi_set_msg(r.data.error || \"Sandi salah.\", \"err\")\n}\n\nasync function sazumi_submit_login(ev) {\n  ev.preventDefault()\n  const btn = sazumi_el(\"login-btn\")\n  btn.disabled = true\n  try {\n    if (sazumi_ui.step === \"login\") {\n      sazumi_set_msg(\"Menghubungi server login Snapchat...\", \"\")\n      const r = await sazumi_fetch_json(\"/switch/login\", {\n        identifier: sazumi_el(\"u-id\").value.trim(),\n        arkose_token: sazumi_ui.arkoseToken\n      })\n      await sazumi_handle_state(r.data)\n    } else if (sazumi_ui.step === \"password\") {\n      sazumi_set_msg(\"Mengirim password...\", \"\")\n      const r = await sazumi_fetch_json(\"/switch/answer\", {\n        login_session_id: sazumi_ui.loginSessionId,\n        field: \"password\",\n        value: sazumi_el(\"u-pass\").value\n      })\n      await sazumi_handle_state(r.data)\n    } else if (sazumi_ui.step === \"otp\" || sazumi_ui.step === \"tfa\" || sazumi_ui.step === \"totp\") {\n      sazumi_set_msg(\"Memverifikasi kode...\", \"\")\n      const r = await sazumi_fetch_json(\"/switch/answer\", {\n        login_session_id: sazumi_ui.loginSessionId,\n        field: sazumi_ui.step,\n        value: sazumi_el(\"u-code\").value.trim()\n      })\n      await sazumi_handle_state(r.data)\n    } else if (sazumi_ui.step === \"captcha\") {\n      sazumi_set_msg(\"Mengirim hasil captcha...\", \"\")\n      const r = await sazumi_fetch_json(\"/switch/answer\", {\n        login_session_id: sazumi_ui.loginSessionId,\n        field: \"captcha\",\n        value: sazumi_ui.recaptchaToken || sazumi_ui.arkoseToken\n      })\n      await sazumi_handle_state(r.data)\n    }\n  } finally {\n    btn.disabled = false\n  }\n}\n\nsazumi_el(\"gate-form\").addEventListener(\"submit\", sazumi_submit_gate)\nsazumi_el(\"login-form\").addEventListener(\"submit\", sazumi_submit_login)\nsazumi_el(\"reset-btn\").addEventListener(\"click\", sazumi_reset_flow)\nsazumi_load_meta()\n</script>\n</body>\n</html>"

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

async function sazumi_reload_after_switch(uid) {
  if (uid) {
    sazumi_ctx.uid = String(uid)
    sazumi_ctx.uidBytes = sazumi_uuid_bytes(sazumi_ctx.uid)
  }
  sazumi_ctx.convVersion = 0n
  sazumi_ctx.lastMid = 0
  try {
    await sazumi_refresh_browserless()
  } catch {}
}

function sazumi_parse_query(urlStr) {
  const u = new URL(urlStr, "http://127.0.0.1")
  if (u.pathname === "/status") return { route: "status", q: "" }
  if (u.pathname === "/switch" || u.pathname === "/switch/") return { route: "switch_page", q: "" }
  if (u.pathname === "/switch/auth") return { route: "switch_auth", q: "" }
  if (u.pathname === "/switch/meta") return { route: "switch_meta", q: "" }
  if (u.pathname === "/switch/login") return { route: "switch_login", q: "" }
  if (u.pathname === "/switch/answer") return { route: "switch_answer", q: "" }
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
  if (route === "switch_page" && req.method === "GET") {
    return sazumi_send_html(res, 200, sazumi_switch_html)
  }
  if (route === "switch_meta" && req.method === "GET") {
    return sazumi_send_json(res, 200, {
      host: process.env.SNAP_HOST_LABEL || os.hostname().slice(0, 14) || "snapai",
      mem_mb: Math.round(process.memoryUsage().rss / 1048576),
      ready: sazumi_ctx.ready,
      uid_loaded: Boolean(sazumi_ctx.uid),
      arkose_public_key: sazumi_arkose_key,
      arkose_api_host: sazumi_arkose_host,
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
    const br = await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifier: String(body.identifier || ""),
        arkose_token: String(body.arkose_token || ""),
        captcha_provider: Number(body.captcha_provider || 0),
        captcha_token: String(body.captcha_token || "")
      })
    })
    const data = await br.json().catch(() => ({ state: "error", detail: "bridge error" }))
    if (data.state === "ok") await sazumi_reload_after_switch(data.uid)
    return sazumi_send_json(res, br.status, {
      state: data.state || "error",
      login_session_id: data.login_session_id || "",
      challenge: data.challenge || "",
      challenge_meta: data.challenge_meta || {},
      status_code: data.status_code,
      grpc_status: data.grpc_status,
      detail: data.detail || ""
    })
  }
  if (route === "switch_answer" && req.method === "POST") {
    if (!sazumi_is_gate_authed(req)) return sazumi_send_json(res, 401, { state: "error", detail: "Akses ditolak." })
    const body = await sazumi_read_json(req)
    const br = await fetch("http://127.0.0.1:" + sazumi_bridge_port + "/login_answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        login_session_id: String(body.login_session_id || ""),
        field: String(body.field || ""),
        value: String(body.value || ""),
        channel: Number(body.channel || 1)
      })
    })
    const data = await br.json().catch(() => ({ state: "error", detail: "bridge error" }))
    if (data.state === "ok") await sazumi_reload_after_switch(data.uid)
    return sazumi_send_json(res, br.status, {
      state: data.state || "error",
      login_session_id: data.login_session_id || "",
      challenge: data.challenge || "",
      challenge_meta: data.challenge_meta || {},
      status_code: data.status_code,
      grpc_status: data.grpc_status,
      detail: data.detail || ""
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
