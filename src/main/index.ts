import { app, BrowserWindow, dialog, ipcMain, nativeTheme, net, protocol, session, shell } from 'electron'
import { pathToFileURL } from 'url'
import { unlink } from 'fs/promises'
import { spawn } from 'child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'fs'
import { basename, join } from 'path'
import { randomUUID } from 'crypto'
import {
  encryptSecret, findProfile, getSettings, publicProfile, store
} from './store'
import type { StoredProfile } from './store'
import { fetchText } from './net'
import { catchupList, loadXtream, resolveStreamUrl, xtreamDetail, xtreamEpgUrl } from './xtream'
import { clearEpgCache, epgRange, loadEpg, nowNext } from './epg'
import {
  activeCount, downloadDir, findRecording, forgetRecording, listRecordings, recordDir,
  startDownload, startRecording, stopAll, stopRecording
} from './recorder'
import { addSchedule, listSchedules, pendingCount, removeSchedule, startScheduler } from './scheduler'
import { getLocks, hasPin, removePin, setLocks, setPin, verifyPin } from './pin'
import { appIcon, hideToTray } from './tray'
import { cancelCheck, startCheck } from './checker'
import { clearAllListCache, clearProfileCache, readCache, writeCache } from './cache'
import { ensureTailServer, stopTailServer, tailUrlFor } from './tail'
import { startProxy, stopAllProxies, stopProxy } from './transcode'
import { checkUpdate, downloadUpdate, getUpdateStatus, initUpdater, installUpdate } from './updater'
import { clearStalkerSession, loadStalker, stalkerLink } from './stalker'
import { isValidMac, normalizeMac } from '../shared/stalker'
import type { CheckOpts, HistoryEntry, Kind, PlayTarget, ProfileInput, Settings } from '../shared/types'

// Kayıt/indirme dosyalarını uygulama içinde oynatmak için özel şema (id ile erişilir, yol açığa çıkmaz)
protocol.registerSchemesAsPrivileged([
  { scheme: 'iptvfile', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, bypassCSP: true } }
])

// Video akıcılığı: GPU kara listesini atla, pencere örtülünce/arka planda oynatmayı kısma
app.commandLine.appendSwitch('ignore-gpu-blocklist')
app.commandLine.appendSwitch('enable-gpu-rasterization')
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')

// Donanım hızlandırma ayarı uygulama hazır olmadan uygulanmalı
if (!getSettings().hwAccel) app.disableHardwareAcceleration()

const DEV_URL = process.env['ELECTRON_RENDERER_URL']
let win: BrowserWindow | null = null
let savedBounds: Electron.Rectangle | null = null
let quitting = false
const quitApp = () => { quitting = true; app.quit() }

function applyNativeTheme(t: Settings['theme']) {
  nativeTheme.themeSource = t === 'light' ? 'light' : t === 'system' ? 'system' : 'dark'
}

function windowBg(t: Settings['theme']): string {
  if (t === 'light') return '#f2f4f8'
  if (t === 'amoled') return '#000000'
  if (t === 'system') return nativeTheme.shouldUseDarkColors ? '#0b0d12' : '#f2f4f8'
  return '#0b0d12'
}

function overlayFor(t: Settings['theme']) {
  const dark = t === 'dark' || t === 'amoled' || (t === 'system' && nativeTheme.shouldUseDarkColors)
  return { color: t === 'amoled' ? '#09090b' : dark ? '#12151c' : '#ffffff', symbolColor: dark ? '#e5e7eb' : '#0f172a', height: 36 }
}

function createWindow() {
  applyNativeTheme(getSettings().theme)
  win = new BrowserWindow({
    width: 1360, height: 840, minWidth: 900, minHeight: 560,
    backgroundColor: windowBg(getSettings().theme), autoHideMenuBar: true, title: 'IPTV Player', icon: appIcon(),
    titleBarStyle: 'hidden',
    ...(process.platform !== 'darwin' ? { titleBarOverlay: overlayFor(getSettings().theme) } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false
    }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!DEV_URL || !url.startsWith(DEV_URL)) e.preventDefault()
  })
  win.on('close', (e) => {
    if (quitting) return
    const toTray = () => hideToTray(win!, quitApp)
    if (getSettings().closeToTray) { e.preventDefault(); toTray(); return }
    const busy = activeCount() + pendingCount()
    if (busy === 0) return
    const choice = dialog.showMessageBoxSync(win!, {
      type: 'question', title: 'Aktif kayıt, indirme veya zamanlı kayıt var',
      message: `${activeCount()} kayıt/indirme sürüyor, ${pendingCount()} zamanlı kayıt bekliyor.`,
      detail: 'Çıkarsanız durdurulur ve zamanlı kayıtlar çalışmaz. Tepsiye küçültürseniz arka planda devam eder.',
      buttons: ['Tepsiye küçült (arka planda sürsün)', 'Çık ve durdur', 'Vazgeç'], defaultId: 0, cancelId: 2
    })
    if (choice === 0) { e.preventDefault(); toTray() }
    else if (choice === 2) e.preventDefault()
  })
  nativeTheme.on('updated', () => {
    if (getSettings().theme !== 'system') return
    try {
      win?.setBackgroundColor(windowBg('system'))
      if (process.platform !== 'darwin') win?.setTitleBarOverlay(overlayFor('system'))
    } catch { /* yok say */ }
  })
  if (DEV_URL) win.loadURL(DEV_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

function isRemote(url: string) {
  if (!/^https?:/i.test(url)) return false
  if (DEV_URL && url.startsWith(DEV_URL)) return false
  if (/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/i.test(url)) return false
  return true
}

function setupSession() {
  const ses = session.defaultSession
  const types = new Set(['xhr', 'media', 'other'])

  // Yayın istekleri için User-Agent (yalnızca uzak xhr/media istekleri)
  ses.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    const h = d.requestHeaders
    if (isRemote(d.url) && types.has(d.resourceType)) h['User-Agent'] = getSettings().userAgent
    cb({ requestHeaders: h })
  })

  // Uzak yayın sunucuları CORS başlığı göndermediğinde oynatıcının çalışması için
  ses.webRequest.onHeadersReceived((d, cb) => {
    const headers = d.responseHeaders ?? {}
    let statusLine = d.statusLine
    if (isRemote(d.url) && types.has(d.resourceType)) {
      for (const k of Object.keys(headers)) if (k.toLowerCase().startsWith('access-control-allow-')) delete headers[k]
      headers['Access-Control-Allow-Origin'] = ['*']
      headers['Access-Control-Allow-Headers'] = ['*']
      headers['Access-Control-Allow-Methods'] = ['GET, HEAD, OPTIONS']
      if (d.method === 'OPTIONS') statusLine = 'HTTP/1.1 200 OK'
    }
    // Üretimde sıkı CSP
    if (app.isPackaged && d.resourceType === 'mainFrame') {
      headers['Content-Security-Policy'] = [
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src * data: blob:; media-src * blob: iptvfile:; connect-src *; worker-src 'self' blob:; " +
        "object-src 'none'; base-uri 'none'"
      ]
    }
    cb({ responseHeaders: headers, statusLine })
  })
}

const handle = <A extends unknown[], R>(ch: string, fn: (...a: A) => R | Promise<R>) =>
  ipcMain.handle(ch, (_e, ...args) => fn(...(args as A)))

function resolveTarget(profileId: string, t: PlayTarget): Promise<string> | string {
  if (t.stalker) return stalkerLink(findProfile(profileId), t.stalker)
  return resolveStreamUrl(profileId, t, getSettings().liveExt)
}

const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length < 4096

function setupIpc() {
  handle('profiles:get', () => store.get('profiles').map(publicProfile))

  handle('profiles:save', (input: ProfileInput) => {
    if (!input || !isStr(input.name) || !['m3u', 'xtream', 'stalker'].includes(input.type)) throw new Error('Geçersiz profil')
    const list = store.get('profiles')
    const existing = input.id ? list.find((p) => p.id === input.id) : undefined
    const p: StoredProfile = {
      id: existing?.id ?? randomUUID(),
      name: input.name.trim(), type: input.type,
      url: input.url?.trim() || undefined, path: input.path || undefined,
      epgUrl: input.epgUrl?.trim() || undefined,
      server: input.server?.trim() || undefined, username: input.username?.trim() || undefined,
      mac: input.mac ? normalizeMac(input.mac) : existing?.mac,
      passwordEnc: input.password ? encryptSecret(input.password) : existing?.passwordEnc
    }
    if (p.type === 'm3u' && !p.url && !p.path) throw new Error('M3U adresi veya dosyası gerekli')
    if (p.type === 'stalker' && (!p.server || !p.mac || !isValidMac(p.mac))) throw new Error('Portal adresi ve geçerli bir MAC adresi (00:1A:79:XX:XX:XX) gerekli')
    if (p.type === 'xtream' && (!p.server || !p.username || !p.passwordEnc)) throw new Error('Sunucu, kullanıcı adı ve şifre gerekli')
    clearStalkerSession(p.id)
    if (existing) clearProfileCache(p.id)
    store.set('profiles', existing ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p])
    return publicProfile(p)
  })

  handle('profiles:delete', (id: string) => {
    store.set('profiles', store.get('profiles').filter((p) => p.id !== id))
    clearProfileCache(id)
    const fav = store.get('favorites'); delete fav[id]; store.set('favorites', fav)
    store.set('history', store.get('history').filter((h) => h.profileId !== id))
  })

  handle('dialog:m3u', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Playlist seç', properties: ['openFile'],
      filters: [{ name: 'Playlist', extensions: ['m3u', 'm3u8'] }, { name: 'Tümü', extensions: ['*'] }]
    })
    if (r.canceled || !r.filePaths[0]) return null
    return { path: r.filePaths[0], name: basename(r.filePaths[0]) }
  })

  handle('playlist:text', async (profileId: string) => {
    const p = findProfile(profileId)
    if (p.path) return readFileSync(p.path, 'utf8')
    if (p.url) {
      const text = await fetchText(p.url)
      writeCache(`m3u-${p.id}`, '.txt', text)
      return text
    }
    throw new Error('Bu profilde playlist kaynağı yok')
  })

  handle('xtream:load', async (profileId: string, kind: Kind) => {
    const p = findProfile(profileId)
    const items = p.type === 'stalker' ? await loadStalker(p, kind) : await loadXtream(profileId, kind)
    writeCache(`x-${p.id}-${kind}`, '.json', JSON.stringify(items))
    return items
  })
  handle('playlist:cached', (profileId: string) => {
    const p = findProfile(profileId)
    return p.url && !p.path ? readCache(`m3u-${p.id}`, '.txt') : null
  })
  handle('xtream:cached', (profileId: string, kind: Kind) => {
    const p = findProfile(profileId)
    const raw = readCache(`x-${p.id}-${kind}`, '.json')
    if (!raw) return null
    try { const v = JSON.parse(raw); return Array.isArray(v) ? v : null } catch { return null }
  })
  handle('xtream:detail', (profileId: string, kind: 'vod' | 'series', id: number) => xtreamDetail(profileId, kind, id))
  handle('stream:resolve', (profileId: string, t: PlayTarget) => resolveTarget(profileId, t))

  handle('epg:load', (profileId: string, fallbackUrl?: string) => {
    const p = findProfile(profileId)
    const url = p.epgUrl || (p.type === 'xtream' ? xtreamEpgUrl(p) : fallbackUrl)
    if (!url) return { ok: false, channels: 0, error: 'EPG adresi yok' }
    return loadEpg(url)
  })
  handle('epg:now', (tvgId: string) => nowNext(String(tvgId)))

  handle('settings:get', () => getSettings())
  handle('settings:set', (s: Partial<Settings>) => {
    const next = { ...getSettings(), ...s }
    store.set('settings', next)
    if (s.theme) {
      applyNativeTheme(next.theme)
      win?.setBackgroundColor(windowBg(next.theme))
      try { if (process.platform !== 'darwin') win?.setTitleBarOverlay(overlayFor(next.theme)) } catch { /* yok say */ }
    }
    return next
  })

  handle('fav:get', (pid: string) => store.get('favorites')[pid] ?? [])
  handle('fav:toggle', (pid: string, itemId: string) => {
    const all = store.get('favorites')
    const cur = new Set(all[pid] ?? [])
    cur.has(itemId) ? cur.delete(itemId) : cur.add(itemId)
    all[pid] = [...cur]
    store.set('favorites', all)
    return all[pid]
  })

  handle('history:get', (pid: string) =>
    store.get('history').filter((h) => h.profileId === pid).sort((a, b) => b.updated - a.updated))
  handle('history:save', (e: HistoryEntry) => {
    const rest = store.get('history').filter((h) => h.key !== e.key)
    store.set('history', [e, ...rest].slice(0, 200))
  })
  handle('history:remove', (key: string) => store.set('history', store.get('history').filter((h) => h.key !== key)))

  handle('cache:clear', async () => {
    clearEpgCache()
    clearAllListCache()
    await session.defaultSession.clearCache()
  })

  handle('window:mini', (on: boolean) => {
    if (!win) return
    if (on) {
      savedBounds = win.getBounds()
      win.setMinimumSize(320, 200)
      win.setAlwaysOnTop(true, 'screen-saver')
      win.setSize(480, 290)
    } else {
      win.setAlwaysOnTop(false)
      win.setMinimumSize(900, 560)
      if (savedBounds) win.setBounds(savedBounds)
    }
  })

  handle('player:external', (url: string) => {
    const exe = getSettings().externalPlayer
    if (!exe) return { ok: false, error: 'Ayarlar sayfasından harici oynatıcı yolunu (mpv.exe / vlc.exe) belirtin.' }
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'Geçersiz adres' }
    try {
      const args = getSettings().externalArgs.split(/\s+/).filter(Boolean)
      spawn(exe, [...args, url], { detached: true, stdio: 'ignore' }).unref()
      return { ok: true }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })

  handle('record:start', async (url: string, title: string, minutes?: number) => {
    if (!isStr(url) || !isStr(title)) throw new Error('Geçersiz kayıt isteği')
    const m = Number.isFinite(minutes) ? Math.min(Math.max(Math.floor(minutes!), 0), 24 * 60) : 0
    await ensureTailServer()
    const r = startRecording(url, title, m)
    return { id: r.id, tailUrl: tailUrlFor(r.id) }
  })
  handle('download:start', (profileId: string, target: PlayTarget, title: string, subdir?: string[]) => {
    if (!isStr(profileId) || !isStr(title) || !target) throw new Error('Geçersiz indirme isteği')
    findProfile(profileId)
    const sub = Array.isArray(subdir) ? subdir.filter(isStr).slice(0, 4) : undefined
    return startDownload(async () => resolveTarget(profileId, target), title, sub)
  })
  handle('record:stop', (id: string) => stopRecording(String(id)))
  handle('record:list', () => listRecordings())
  handle('record:open', async (id: string) => {
    const r = findRecording(String(id))
    if (!r) return { ok: false, error: 'Kayıt bulunamadı' }
    const err = await shell.openPath(r.file)
    return err ? { ok: false, error: err } : { ok: true }
  })
  handle('record:folder', async (id?: string, kind?: 'record' | 'download') => {
    const r = id ? findRecording(String(id)) : undefined
    if (r) shell.showItemInFolder(r.file)
    else shell.openPath(kind === 'download' ? downloadDir() : recordDir())
  })
  handle('record:delete', async (id: string) => {
    const r = findRecording(String(id))
    if (!r) return
    stopRecording(r.id)
    await new Promise((res) => setTimeout(res, 300))
    try { await unlink(r.file) } catch { /* dosya yok say */ }
    forgetRecording(r.id)
  })
  handle('dialog:folder', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Kayıt klasörü seç', properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  })

  handle('epg:range', (ids: string[], from: number, to: number) =>
    Array.isArray(ids) ? epgRange(ids.map(String), Number(from), Number(to)) : {})
  handle('catchup:list', (profileId: string, streamId: number) => catchupList(profileId, Number(streamId)))

  handle('schedule:add', (profileId: string, target: PlayTarget, title: string, startAt: number, minutes: number) => {
    if (!isStr(profileId) || !isStr(title) || !target) throw new Error('Geçersiz zamanlama')
    findProfile(profileId)
    return addSchedule(profileId, target, title, Number(startAt), Number(minutes))
  })
  handle('schedule:list', () => listSchedules())
  handle('schedule:remove', (id: string) => removeSchedule(String(id)))

  handle('pin:status', () => hasPin())
  handle('pin:verify', (pin: string) => verifyPin(pin))
  handle('pin:set', (pin: string, oldPin?: string) => setPin(pin, oldPin))
  handle('pin:remove', (oldPin: string) => removePin(oldPin))
  handle('locks:get', (profileId: string) => getLocks(String(profileId)))
  handle('locks:set', (profileId: string, groups: string[], pin?: string) =>
    setLocks(String(profileId), Array.isArray(groups) ? groups : [], pin))

  handle('check:start', (links: { url: string; label?: string }[], opts: CheckOpts) => {
    if (!Array.isArray(links) || links.length === 0) throw new Error('Denetlenecek link yok')
    const clean = links.slice(0, 5000).filter((l) => l && isStr(l.url)).map((l) => ({ url: l.url, label: typeof l.label === 'string' ? l.label.slice(0, 120) : undefined }))
    return startCheck(clean, {
      timeoutSec: Number(opts?.timeoutSec) || 12, concurrency: Number(opts?.concurrency) || 6,
      deep: !!opts?.deep, count: !!opts?.count
    }, (e) => win?.webContents.send('check:event', e))
  })
  handle('check:cancel', (id: string) => cancelCheck(String(id)))
  handle('file:openText', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Metin dosyası seç', properties: ['openFile'],
      filters: [{ name: 'Metin', extensions: ['txt', 'm3u', 'm3u8', 'csv', 'list'] }, { name: 'Tümü', extensions: ['*'] }]
    })
    if (r.canceled || !r.filePaths[0]) return null
    if (statSync(r.filePaths[0]).size > 20 * 1024 * 1024) throw new Error('Dosya çok büyük (en fazla 20 MB)')
    return readFileSync(r.filePaths[0], 'utf8')
  })
  handle('file:saveText', async (name: string, content: string) => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Kaydet', defaultPath: String(name || 'liste.txt'),
      filters: [{ name: 'Metin / CSV', extensions: ['txt', 'csv', 'm3u'] }, { name: 'Tümü', extensions: ['*'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, String(content), 'utf8')
    return r.filePath
  })
  handle('proxy:start', (url: string, video: 'copy' | 'transcode', preSec: number) =>
    startProxy(String(url), video === 'transcode' ? 'transcode' : 'copy', Number(preSec)))
  handle('proxy:stop', (id: string) => stopProxy(String(id)))
  handle('app:metrics', () => {
    const m = app.getAppMetrics()
    const sum = (types: string[]) => Math.round(m.filter((x) => types.includes(x.type)).reduce((a, x) => a + x.cpu.percentCPUUsage, 0))
    const g = app.getGPUFeatureStatus() as unknown as Record<string, string>
    return {
      cpu: { renderer: sum(['Tab']), gpu: sum(['GPU']), main: sum(['Browser']), other: sum(['Utility', 'Zygote', 'Unknown']) },
      videoDecode: String(g.video_decode ?? '?'), gpuCompositing: String(g.gpu_compositing ?? '?')
    }
  })
  handle('app:version', () => app.getVersion())
  handle('update:status', () => getUpdateStatus())
  handle('update:check', () => checkUpdate())
  handle('update:download', () => downloadUpdate())
  handle('update:install', () => installUpdate())

  handle('app:relaunch', () => { app.relaunch(); app.exit(0) })
}

app.whenReady().then(() => {
  setupSession()
  setupIpc()
  protocol.handle('iptvfile', (req) => {
    // iptvfile://rec/<kayıt-id>.<uzantı>
    const u = new URL(req.url)
    const id = decodeURIComponent(u.pathname).replace(/^\//, '').replace(/\.[a-z0-9]+$/i, '')
    const r = findRecording(id)
    if (!r || !r.file || !existsSync(r.file)) return new Response('Bulunamadı', { status: 404 })
    return net.fetch(pathToFileURL(r.file).toString(), { headers: req.headers })
  })
  createWindow()
  startScheduler((pid, t) => resolveTarget(pid, t), (info) => win?.webContents.send('record:auto', info))
  initUpdater(() => win, () => { quitting = true })
  if (getSettings().autoUpdate) setTimeout(() => { checkUpdate() }, 20_000)
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('before-quit', () => { quitting = true; stopAll(); stopAllProxies(); stopTailServer() })
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

// Harici bağlantıları sistem tarayıcısında aç (yalnızca https)
app.on('web-contents-created', (_e, wc) => {
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
})
