import http from "node:http"
import fs from "node:fs"
import { spawn } from "node:child_process"

const sazumi_port = Number(process.env.PORT || 3002)
const sazumi_cdp_port = Number(process.env.CDP_PORT || 9444)
const sazumi_profile = "/workspace/snapai/profile"
const sazumi_home = "https://www.snapchat.com/web"
const sazumi_chat = "https://www.snapchat.com/web/REDACTED_SNAP_MYAI_CONV"
const sazumi_ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
const sazumi_headless = process.env.HEADLESS !== "0"

let sazumi_proc = null
let sazumi_ws = null
let sazumi_msg_id = 1
let sazumi_pending = new Map()
let sazumi_queue = Promise.resolve()
let sazumi_busy = 0
let sazumi_ready_chat = false

const sazumi_sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function sazumi_find_chrome() {
  const list = [
    process.env.CHROME_PATH,
    process.env.CHROME_BIN,
    "/home/box/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean)
  for (const p of list) {
    if (fs.existsSync(p)) return p
  }
  throw new Error("chrome binary tidak ditemukan")
}

async function sazumi_cdp_targets() {
  const res = await fetch(`http://127.0.0.1:${sazumi_cdp_port}/json`, { signal: AbortSignal.timeout(4000) })
  if (!res.ok) throw new Error(`cdp http ${res.status}`)
  return res.json()
}

async function sazumi_wait_cdp(timeoutMs = 20000) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    try {
      const list = await sazumi_cdp_targets()
      const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl)
      if (page) return page
    } catch {}
    await sazumi_sleep(250)
  }
  throw new Error("timeout menunggu cdp")
}

function sazumi_reset_ws() {
  for (const [, p] of sazumi_pending) p.reject(new Error("cdp terputus"))
  sazumi_pending.clear()
  if (sazumi_ws) {
    try { sazumi_ws.close() } catch {}
    sazumi_ws = null
  }
}

async function sazumi_connect_cdp() {
  sazumi_reset_ws()
  const list = await sazumi_cdp_targets()
  const page = list.find((t) => t.type === "page" && t.url && t.url.includes("snapchat.com") && t.webSocketDebuggerUrl)
    || list.find((t) => t.type === "page" && t.webSocketDebuggerUrl)
  if (!page) throw new Error("target halaman tidak ditemukan")
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(page.webSocketDebuggerUrl)
    const timer = setTimeout(() => { try { ws.close() } catch {}; reject(new Error("ws timeout")) }, 10000)
    ws.addEventListener("open", () => {
      clearTimeout(timer)
      sazumi_ws = ws
      resolve()
    })
    ws.addEventListener("error", () => {
      clearTimeout(timer)
      reject(new Error("ws gagal tersambung"))
    })
    ws.addEventListener("close", () => {
      if (sazumi_ws === ws) sazumi_reset_ws()
    })
    ws.addEventListener("message", (ev) => {
      let data
      try { data = JSON.parse(String(ev.data)) } catch { return }
      if (data.id && sazumi_pending.has(data.id)) {
        const p = sazumi_pending.get(data.id)
        sazumi_pending.delete(data.id)
        if (data.error) p.reject(new Error(data.error.message || "cdp error"))
        else p.resolve(data.result || {})
      }
    })
  })
  await sazumi_cdp("Page.enable").catch(() => {})
  await sazumi_cdp("Runtime.enable").catch(() => {})
  await sazumi_cdp("Network.setUserAgentOverride", { userAgent: sazumi_ua, acceptLanguage: "en-US,en;q=0.9" }).catch(() => {})
}

function sazumi_cdp(method, params = {}, timeoutMs = 20000) {
  if (!sazumi_ws || sazumi_ws.readyState !== WebSocket.OPEN) {
    return Promise.reject(new Error("cdp belum tersambung"))
  }
  const id = sazumi_msg_id++
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (sazumi_pending.has(id)) {
        sazumi_pending.delete(id)
        reject(new Error(`cdp timeout ${method}`))
      }
    }, timeoutMs)
    sazumi_pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v) },
      reject: (e) => { clearTimeout(timer); reject(e) }
    })
    try {
      sazumi_ws.send(JSON.stringify({ id, method, params }))
    } catch (e) {
      clearTimeout(timer)
      sazumi_pending.delete(id)
      reject(e)
    }
  })
}

async function sazumi_eval(expression) {
  const res = await sazumi_cdp("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true
  })
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.text || "eval error")
  }
  return res.result ? res.result.value : undefined
}

async function sazumi_launch() {
  if (sazumi_proc && sazumi_proc.exitCode === null) {
    try { sazumi_proc.kill("SIGTERM") } catch {}
    await sazumi_sleep(1000)
  }
  sazumi_ready_chat = false
  const bin = sazumi_find_chrome()
  const args = [
    `--user-data-dir=${sazumi_profile}`,
    `--remote-debugging-port=${sazumi_cdp_port}`,
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-blink-features=AutomationControlled",
    "--window-size=1280,800",
    `--user-agent=${sazumi_ua}`,
    "--lang=en-US"
  ]
  if (sazumi_headless) args.unshift("--headless=new")
  args.push(sazumi_home)
  const proc = spawn(bin, args, { stdio: "ignore", detached: false })
  sazumi_proc = proc
  proc.on("exit", () => {
    if (sazumi_proc === proc) {
      sazumi_proc = null
      sazumi_ready_chat = false
      sazumi_reset_ws()
    }
  })
  await sazumi_wait_cdp(20000)
  await sazumi_connect_cdp()
  await sazumi_sleep(3000)
  await sazumi_open_myai().catch(() => {})
}

async function sazumi_alive() {
  if (!sazumi_proc || sazumi_proc.exitCode !== null) {
    await sazumi_launch()
    return
  }
  if (!sazumi_ws || sazumi_ws.readyState !== WebSocket.OPEN) {
    try {
      await sazumi_connect_cdp()
    } catch {
      await sazumi_launch()
    }
  }
}

async function sazumi_login_state() {
  await sazumi_alive()
  const info = await sazumi_eval(`(() => {
    const pw = document.querySelector('input[type="password"]')
    const user = document.querySelector('input[name="accountIdentifier"], input#accountIdentifier, input[name="username"]')
    const edit = document.querySelector('[contenteditable="true"], textarea')
    const text = document.body ? document.body.innerText.slice(0, 3000) : ""
    return {
      url: location.href,
      pw: !!pw,
      user: !!user,
      edit: !!edit,
      myai: /My AI/.test(text),
      loginText: /log in|sign up|masuk/i.test(text)
    }
  })()`).catch(() => ({ url: "", pw: false, user: false, edit: false, myai: false, loginText: false }))
  const url = info.url || ""
  const logged = /snapchat\.com\/web(\/|$|\?)/.test(url)
    || (info.myai && !info.pw && !info.user)
    || (info.edit && !info.pw && !info.user && /\/web/.test(url) && !info.loginText)
  return { logged: !!logged && !info.pw && !info.user, url, info }
}

async function sazumi_has_input() {
  return sazumi_eval(`(() => {
    const sels = [
      '[placeholder="Send a chat" i]',
      '[aria-placeholder="Send a chat" i]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      'textarea',
      'input[placeholder*="Send" i]',
      'input[placeholder*="chat" i]'
    ]
    for (const s of sels) {
      const list = [...document.querySelectorAll(s)]
      const el = list[list.length - 1]
      if (el) {
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) return true
      }
    }
    return false
  })()`).catch(() => false)
}

async function sazumi_open_myai() {
  if (sazumi_ready_chat && (await sazumi_has_input())) return true
  const url = await sazumi_eval("location.href").catch(() => "")
  if (!String(url).includes("REDACTED_SNAP_MYAI_CONV")) {
    const clicked = await sazumi_eval(`(() => {
      const spans = [...document.querySelectorAll("span, div")]
      for (const el of spans) {
        if (el.childElementCount === 0 && (el.textContent || "").trim() === "My AI") {
          const r = el.getBoundingClientRect()
          if (r.width > 0 && r.height > 0) {
            el.click()
            return true
          }
        }
      }
      return false
    })()`).catch(() => false)
    if (clicked) await sazumi_sleep(1200)
    if (!(await sazumi_has_input())) {
      await sazumi_cdp("Page.navigate", { url: sazumi_chat }).catch(() => {})
      await sazumi_sleep(2500)
    }
  }
  for (let i = 0; i < 25; i++) {
    if (await sazumi_has_input()) {
      sazumi_ready_chat = true
      return true
    }
    await sazumi_sleep(400)
  }
  return false
}

async function sazumi_bubbles() {
  return sazumi_eval(`(() => {
    const ul = document.querySelector('ul[id^="cv-"]')
    if (!ul) return []
    const out = []
    for (const li of ul.children) {
      const header = li.querySelector("header")
      if (!header) continue
      const label = header.querySelector("span")
      const who = ((label ? label.textContent : header.textContent) || "").trim().toUpperCase()
      if (who !== "ME" && who !== "MY AI") continue
      const parts = [...li.querySelectorAll("span.ogn1z")].map((e) => (e.innerText || "").trim()).filter(Boolean)
      const text = parts.join(String.fromCharCode(10)).trim()
      out.push({ who, mine: who === "ME", text })
    }
    return out
  })()`).catch(() => [])
}

async function sazumi_focus_input() {
  return sazumi_eval(`(() => {
    const sels = [
      '[placeholder="Send a chat" i]',
      '[aria-placeholder="Send a chat" i]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      'textarea',
      'input[placeholder*="Send" i]',
      'input[placeholder*="chat" i]'
    ]
    for (const s of sels) {
      const list = [...document.querySelectorAll(s)]
      const el = list[list.length - 1]
      if (el) {
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) {
          el.focus()
          if (el.isContentEditable) {
            const sel = window.getSelection()
            const range = document.createRange()
            range.selectNodeContents(el)
            sel.removeAllRanges()
            sel.addRange(range)
          } else {
            el.select()
          }
          return true
        }
      }
    }
    return false
  })()`)
}

async function sazumi_wait_reply(beforeCount) {
  const start = Date.now()
  let last = ""
  let stableSince = 0
  while (Date.now() - start < 45000) {
    await sazumi_sleep(150)
    const now = await sazumi_bubbles()
    let sentIdx = -1
    for (let i = now.length - 1; i >= beforeCount; i--) {
      if (now[i].mine) { sentIdx = i; break }
    }
    if (sentIdx < 0) continue
    const replies = []
    for (let i = sentIdx + 1; i < now.length; i++) {
      if (now[i].mine) break
      if (now[i].text) replies.push(now[i].text)
    }
    const text = replies.join("\n").trim()
    if (!text) continue
    if (text === last) {
      if (Date.now() - stableSince >= 900) return text
    } else {
      last = text
      stableSince = Date.now()
    }
  }
  throw new Error("timeout menunggu balasan My AI")
}

async function sazumi_ask(q) {
  const st = await sazumi_login_state()
  if (!st.logged) throw new Error("need_login")
  const ok = await sazumi_open_myai()
  if (!ok) throw new Error("kotak pesan My AI tidak ditemukan")
  const beforeCount = (await sazumi_bubbles()).length
  const focused = await sazumi_focus_input()
  if (!focused) throw new Error("gagal fokus kotak pesan")
  await sazumi_cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 })
  await sazumi_cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 })
  await sazumi_cdp("Input.insertText", { text: q })
  await sazumi_cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r" })
  await sazumi_cdp("Input.dispatchKeyEvent", { type: "char", text: "\r" })
  await sazumi_cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
  return sazumi_wait_reply(beforeCount)
}

function sazumi_enqueue(fn) {
  sazumi_busy++
  const run = sazumi_queue.then(fn, fn)
  sazumi_queue = run.catch(() => {})
  return run.finally(() => { sazumi_busy-- })
}

function sazumi_json(res, code, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" })
  res.end(body)
}

function sazumi_parse_q(u) {
  if (u.searchParams.has("q")) return u.searchParams.get("q")
  const p = decodeURIComponent(u.pathname)
  const m = p.match(/^\/?q=(.*)$/s)
  if (m) return m[1]
  return null
}

function sazumi_shutdown() {
  sazumi_reset_ws()
  if (sazumi_proc && sazumi_proc.exitCode === null) {
    try { sazumi_proc.kill("SIGTERM") } catch {}
  }
  process.exit(0)
}

const sazumi_server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://localhost")
    if (u.pathname === "/status") {
      const st = await sazumi_enqueue(() => sazumi_login_state()).catch((e) => ({ logged: false, url: "", error: e.message }))
      return sazumi_json(res, 200, {
        status: st.logged ? "logged_in" : "need_login",
        mode: sazumi_headless ? "headless" : "headed",
        transport: "cdp",
        url: st.url,
        busy: sazumi_busy > 1,
        ...(st.error ? { error: st.error } : {})
      })
    }
    const q = sazumi_parse_q(u)
    if (q === null || q.trim() === "") return sazumi_json(res, 400, { status: false, error: "parameter q kosong" })
    const reply = await sazumi_enqueue(() => sazumi_ask(q))
    return sazumi_json(res, 200, { status: true, q, reply })
  } catch (e) {
    return sazumi_json(res, 200, { status: false, error: e.message })
  }
})

sazumi_server.listen(sazumi_port, process.env.HOST || "127.0.0.1", () => console.log("snapai light listen", sazumi_port))
sazumi_enqueue(() => sazumi_launch()).then(() => console.log("cdp ready")).catch((e) => console.log("launch error", e.message))

process.on("SIGTERM", sazumi_shutdown)
process.on("SIGINT", sazumi_shutdown)
fs.writeFileSync("/workspace/snapai/light_server.pid", String(process.pid))
