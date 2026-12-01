import { app } from 'electron'
import { mkdirSync, readFileSync, readdirSync, rmSync } from 'fs'
import { promises as fsp } from 'fs'
import { join } from 'path'

/** Liste önbelleği: uygulama açılışında kanalların anında görünmesi ve internet yokken çalışması için. */
const MAX_BYTES = 120 * 1024 * 1024

const dir = () => {
  const d = join(app.getPath('userData'), 'cache')
  mkdirSync(d, { recursive: true })
  return d
}
const file = (key: string, ext: string) => join(dir(), key.replace(/[^a-zA-Z0-9-]/g, '') + ext)

export function readCache(key: string, ext: string): string | null {
  try { return readFileSync(file(key, ext), 'utf8') } catch { return null }
}

export function writeCache(key: string, ext: string, data: string) {
  if (data.length > MAX_BYTES) return
  fsp.writeFile(file(key, ext), data, 'utf8').catch(() => { /* önbellek isteğe bağlıdır */ })
}

/** Bir profile ait tüm önbellek dosyalarını siler (adres/kimlik değişince veya profil silinince). */
export function clearProfileCache(profileId: string) {
  const id = profileId.replace(/[^a-zA-Z0-9-]/g, '')
  try {
    for (const f of readdirSync(dir())) {
      if (f.startsWith(`m3u-${id}`) || f.startsWith(`x-${id}-`)) rmSync(join(dir(), f), { force: true })
    }
  } catch { /* yok say */ }
}

export function clearAllListCache() {
  try { for (const f of readdirSync(dir())) rmSync(join(dir(), f), { force: true }) } catch { /* yok say */ }
}
