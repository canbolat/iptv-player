import http from 'http'
import { promises as fsp } from 'fs'
import type { AddressInfo } from 'net'
import { findRecording } from './recorder'

/**
 * Kaydedilen dosyanın "kuyruğunu" canlı yayın gibi sunan yerel sunucu.
 * İzlediğiniz kanalı kaydederken oynatıcı yayını buradan okur; böylece sağlayıcıya
 * ikinci bir bağlantı açılmaz (çoğu hesap tek bağlantıya izin verir).
 */
const START_BACK = 1.5 * 1024 * 1024
let server: http.Server | null = null
let port = 0

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function serve(req: http.IncomingMessage, res: http.ServerResponse) {
  const m = /^\/tail\/([A-Za-z0-9-]+)\.ts/.exec(req.url || '')
  const id = m?.[1]
  const rec = id ? findRecording(id) : undefined
  if (!id || !rec || !rec.file) { res.writeHead(404); res.end(); return }

  res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' })
  res.flushHeaders()
  let closed = false
  res.on('close', () => { closed = true })

  let fh: fsp.FileHandle | null = null
  try {
    fh = await fsp.open(rec.file, 'r')
    let pos = Math.max(0, (await fh.stat()).size - START_BACK)
    pos -= pos % 188 // MPEG-TS paket sınırına hizala
    const buf = Buffer.allocUnsafe(256 * 1024)
    while (!closed) {
      const { bytesRead } = await fh.read(buf, 0, buf.length, pos)
      if (bytesRead > 0) {
        pos += bytesRead
        if (!res.write(Buffer.from(buf.subarray(0, bytesRead)))) {
          await new Promise<void>((r) => { res.once('drain', () => r()); res.once('close', () => r()) })
        }
        continue
      }
      // Dosya sonuna gelindi: kayıt sürüyorsa yeni veri bekle, bittiyse yayını kapat
      if (findRecording(id)?.status !== 'recording') break
      await sleep(120)
    }
  } catch {
    /* dosya silinmiş olabilir: bağlantıyı kapat */
  } finally {
    try { await fh?.close() } catch { /* yok say */ }
    res.end()
  }
}

export function ensureTailServer(): Promise<number> {
  if (server && port) return Promise.resolve(port)
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => { serve(req, res) })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      port = (server!.address() as AddressInfo).port
      resolve(port)
    })
  })
}

export const tailUrlFor = (id: string): string | undefined => (port ? `http://127.0.0.1:${port}/tail/${id}.ts` : undefined)

export function stopTailServer() {
  server?.close()
  server = null
  port = 0
}
