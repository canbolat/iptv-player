import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseM3U, norm } from '../src/shared/m3u.ts'

test('temel kanal ayrıştırma', () => {
  const r = parseM3U(`#EXTM3U url-tvg="http://epg.example/guide.xml"
#EXTINF:-1 tvg-id="trt1.tr" tvg-logo="http://x/logo.png" group-title="Ulusal",TRT 1
http://example.com/live/1.m3u8
#EXTINF:-1 tvg-id="" group-title="Haber",Kanal Haber
http://example.com/live/2.ts
`)
  assert.equal(r.items.length, 2)
  assert.equal(r.items[0].name, 'TRT 1')
  assert.equal(r.items[0].tvgId, 'trt1.tr')
  assert.equal(r.items[0].logo, 'http://x/logo.png')
  assert.equal(r.items[0].group, 'Ulusal')
  assert.equal(r.items[1].tvgId, undefined)
  assert.equal(r.epgUrl, 'http://epg.example/guide.xml')
  assert.equal(r.skipped, 0)
})

test('bozuk satırlar atlanır, çökmez', () => {
  const r = parseM3U(`#EXTM3U
http://orphan.example/no-extinf.m3u8
#EXTINF:-1 group-title="A",Url yok
#EXTINF:-1 group-title="A",Geçerli
http://example.com/ok
#EXTINF:-1,Geçersiz url
not-a-url
%%% çöp satır
`)
  assert.equal(r.items.length, 1)
  assert.equal(r.items[0].name, 'Geçerli')
  assert.equal(r.skipped, 4)
})

test('tırnak içindeki virgül kanal adını bozmaz', () => {
  const r = parseM3U(`#EXTINF:-1 tvg-name="A, B" group-title="X, Y",Gerçek Ad
http://example.com/1
`)
  assert.equal(r.items[0].name, 'Gerçek Ad')
  assert.equal(r.items[0].group, 'X, Y')
})

test('BOM, CRLF, EXTGRP ve EXTVLCOPT', () => {
  const r = parseM3U('\uFEFF#EXTM3U\r\n#EXTGRP:Spor\r\n#EXTINF:-1,Spor 1\r\n#EXTVLCOPT:http-user-agent=Test/1.0\r\nhttp://example.com/s1\r\n')
  assert.equal(r.items.length, 1)
  assert.equal(r.items[0].group, 'Spor')
  assert.equal(r.items[0].userAgent, 'Test/1.0')
})

test('boş ve anlamsız girdi', () => {
  assert.deepEqual(parseM3U('').items, [])
  assert.deepEqual(parseM3U('   \n\n').items, [])
  assert.doesNotThrow(() => parseM3U(undefined as unknown as string))
})

test('100 bin kanal makul sürede ayrıştırılır', () => {
  const parts: string[] = ['#EXTM3U']
  for (let i = 0; i < 100_000; i++) {
    parts.push(`#EXTINF:-1 tvg-id="c${i}" tvg-logo="http://x/${i}.png" group-title="G${i % 50}",Kanal ${i}`)
    parts.push(`http://example.com/live/${i}.m3u8`)
  }
  const t = Date.now()
  const r = parseM3U(parts.join('\n'))
  const ms = Date.now() - t
  assert.equal(r.items.length, 100_000)
  assert.ok(ms < 3000, `çok yavaş: ${ms}ms`)
})

test('Türkçe arama normalleştirme', () => {
  assert.equal(norm('İstanbul ŞEHİR'), norm('istanbul sehir'))
  assert.equal(norm('Işık'), 'isik')
})

import { classify, groupSeries, parseEpisodeName } from '../src/shared/m3u.ts'

test('içerik türü: canlı, film, dizi', () => {
  assert.equal(classify('http://h/live/u/p/1.ts', 'Spor', 'Spor 1'), 'live')
  assert.equal(classify('http://h/u/p/123', 'Haber', 'Haber'), 'live')
  assert.equal(classify('http://h/movie/u/p/5.mkv', 'Aksiyon', 'Film'), 'vod')
  assert.equal(classify('http://h/series/u/p/9.mp4', 'X', 'Y'), 'series')
  assert.equal(classify('http://h/files/film.mp4', 'Komedi', 'Bir Film (2020)'), 'vod')
  assert.equal(classify('http://h/files/a.mp4', 'Diziler', 'Bir Dizi'), 'series')
  assert.equal(classify('http://h/files/a.mkv', 'Tümü', 'Show S02E05'), 'series')
  // canlı sinema kanalı, kategori adı "film" içerse de canlı kalır
  assert.equal(classify('http://h/stream/77.m3u8', 'Film Kanalları', 'Sinema 1'), 'live')
})

test('bölüm adı ayrıştırma', () => {
  assert.deepEqual(parseEpisodeName('Breaking Bad S01E02'), { title: 'Breaking Bad', season: 1, episode: 2 })
  assert.deepEqual(parseEpisodeName('Show - S3 E10'), { title: 'Show', season: 3, episode: 10 })
  assert.deepEqual(parseEpisodeName('Dizi 2x05'), { title: 'Dizi', season: 2, episode: 5 })
  assert.deepEqual(parseEpisodeName('Gibi 1. Sezon 4. Bölüm'), { title: 'Gibi', season: 1, episode: 4 })
  assert.equal(parseEpisodeName('Sadece Film'), null)
})

test('diziler gruplanır, sezon ve bölümler sıralanır', () => {
  const r = parseM3U(`#EXTM3U
#EXTINF:-1 group-title="Diziler",Show S01E02
http://h/series/u/p/2.mkv
#EXTINF:-1 group-title="Diziler",Show S01E01
http://h/series/u/p/1.mkv
#EXTINF:-1 group-title="Diziler",Show S02E01
http://h/series/u/p/3.mkv
#EXTINF:-1 group-title="Diziler",Baska S01E01
http://h/series/u/p/4.mkv
`)
  const series = groupSeries(r.items.filter((i) => i.kind === 'series'))
  assert.equal(series.length, 2)
  const show = series.find((s) => s.name === 'Show')!
  assert.deepEqual(Object.keys(show.localDetail!.seasons!), ['1', '2'])
  assert.deepEqual(show.localDetail!.seasons!['1'].map((e) => e.episode), [1, 2])
})

import { isValidMac, normalizeMac, stalkerCandidates, stripCmd } from '../src/shared/stalker.ts'

test('stalker: MAC doğrulama', () => {
  assert.equal(isValidMac('00:1A:79:AB:CD:EF'), true)
  assert.equal(isValidMac('00-1a-79-ab-cd-ef'), true)
  assert.equal(isValidMac('00:1A:79:AB:CD'), false)
  assert.equal(isValidMac('zz:1A:79:AB:CD:EF'), false)
  assert.equal(normalizeMac(' 00-1a-79-ab-cd-ef '), '00:1A:79:AB:CD:EF')
})

test('stalker: uç nokta adayları', () => {
  assert.deepEqual(stalkerCandidates('http://h.example:8080/c/'), [
    'http://h.example:8080/portal.php', 'http://h.example:8080/server/load.php',
    'http://h.example:8080/stalker_portal/server/load.php'])
  assert.deepEqual(stalkerCandidates('h.example/stalker_portal/c'), [
    'http://h.example/stalker_portal/portal.php', 'http://h.example/stalker_portal/server/load.php'])
  assert.deepEqual(stalkerCandidates('http://h/portal.php'), ['http://h/portal.php'])
})

test('stalker: komut ön ekini temizleme', () => {
  assert.equal(stripCmd('ffmpeg http://s/live/1.ts?x=1'), 'http://s/live/1.ts?x=1')
  assert.equal(stripCmd('ffrt3 http://s/ch/5'), 'http://s/ch/5')
  assert.equal(stripCmd('http://s/direct'), 'http://s/direct')
})

import { catchupMinutes, catchupPath, formatCatchupStart } from '../src/shared/catchup.ts'

test('catch-up: başlangıç biçimi ve süre', () => {
  assert.equal(formatCatchupStart('2024-05-01 20:00:00'), '2024-05-01:20-00')
  assert.equal(formatCatchupStart('2024-05-01T07:05:00'), '2024-05-01:07-05')
  assert.equal(formatCatchupStart('bozuk'), null)
  assert.equal(catchupMinutes(0, 3600), 60)
  assert.equal(catchupMinutes(0, 3601), 61)
  assert.equal(catchupMinutes(10, 10), 1)
  assert.equal(catchupPath('u', 'p', 60, '2024-05-01:20-00', 7), '/timeshift/u/p/60/2024-05-01:20-00/7.ts')
})

import { buildFfmpegArgs } from '../src/shared/ffmpeg.ts'

test('ffmpeg: komut satırı', () => {
  const a = buildFfmpegArgs('http://h/live/1.ts', 'UA/1', 'copy')
  assert.ok(a.includes('-reconnect') && a.includes('UA/1'))
  assert.deepEqual(a.slice(a.indexOf('-c:v'), a.indexOf('-c:v') + 2), ['-c:v', 'copy'])
  assert.ok(a.includes('aac') && a[a.length - 1] === 'pipe:1')
  const b = buildFfmpegArgs('http://h/x.m3u8', 'UA', 'transcode')
  assert.ok(b.includes('libx264'))
  const c = buildFfmpegArgs('rtmp://h/x', 'UA', 'copy')
  assert.ok(!c.includes('-reconnect'))
})

import {
  PlaylistScanner, activeLinksText, extractLinks, parseXtreamUrl, sortResults, toCsv, verifyMedia
} from '../src/shared/checker.ts'
import type { CheckResult } from '../src/shared/types.ts'

test('denetleyici: linkleri metinden çıkarma', () => {
  const r = extractLinks(`# yorum
Sağlayıcı A - http://a.example:8080/get.php?username=u&password=p&type=m3u_plus
http://b.example/list.m3u8,
https://c.example/x.m3u  (not)
http://b.example/list.m3u8
metin yok
// atla http://gizli.example/x`)
  assert.equal(r.length, 3)
  assert.equal(r[0].label, 'Sağlayıcı A')
  assert.equal(r[1].url, 'http://b.example/list.m3u8')
  assert.equal(r[2].url, 'https://c.example/x.m3u')
})

test('denetleyici: Xtream linki ayrıştırma', () => {
  assert.deepEqual(parseXtreamUrl('http://h.example:8080/get.php?username=u&password=p&type=m3u_plus'),
    { base: 'http://h.example:8080', user: 'u', pass: 'p', kind: 'playlist' })
  assert.deepEqual(parseXtreamUrl('http://h.example/x/player_api.php?username=u&password=p'),
    { base: 'http://h.example/x', user: 'u', pass: 'p', kind: 'api' })
  assert.deepEqual(parseXtreamUrl('http://h.example:80/live/user1/pass1/123.ts'),
    { base: 'http://h.example', user: 'user1', pass: 'pass1', kind: 'stream' })
  assert.equal(parseXtreamUrl('http://h.example/list.m3u'), null)
  assert.equal(parseXtreamUrl('bozuk'), null)
})

test('denetleyici: playlist tarayıcı parça sınırında doğru sayar', () => {
  const text = '#EXTM3U\n#EXTINF:-1,A\nhttp://h/live/u/p/1.ts\n#EXTINF:-1,B\nhttp://h/movie/u/p/2.mkv\n#EXTINF:-1,C\nhttp://h/series/u/p/3.mp4\n#EXTINF:-1,D\nhttp://h/9'
  const sc = new PlaylistScanner(5)
  for (let i = 0; i < text.length; i += 7) sc.push(text.slice(i, i + 7)) // keyfi parçalar
  sc.end()
  assert.equal(sc.extinf, 4)
  assert.deepEqual([sc.live, sc.vod, sc.series], [2, 1, 1])
  assert.equal(sc.pickSamples(5).length, 2)
})

test('denetleyici: medya doğrulama', () => {
  const ts = new Uint8Array(188 * 3)
  for (let i = 0; i < 3; i++) ts[i * 188] = 0x47
  assert.deepEqual(verifyMedia(ts), { ok: true, format: 'MPEG-TS' })
  const mp4 = new Uint8Array(64); mp4.set([0x66, 0x74, 0x79, 0x70], 4)
  assert.equal(verifyMedia(mp4).format, 'MP4')
  const html = new TextEncoder().encode('<html><body>Giriş yapın</body></html>')
  assert.deepEqual(verifyMedia(html), { ok: false, reason: 'HTML sayfası döndü' })
  assert.equal(verifyMedia(new Uint8Array(0)).ok, false)
  assert.equal(verifyMedia(new TextEncoder().encode('{"error":"x"}')).ok, false)
})

const mk = (id: number, p: Partial<CheckResult>): CheckResult =>
  ({ id, url: `http://h${id}/x`, host: `h${id}`, kind: 'playlist', status: 'active', ...p })

test('denetleyici: sıralama ve dışa aktarma', () => {
  const list = [
    mk(1, { status: 'dead', ms: 10 }),
    mk(2, { ms: 500, channels: 100 }),
    mk(3, { ms: 120, channels: 50 }),
    mk(4, { status: 'partial', ms: 50, deep: { ok: 1, total: 3 } }),
    mk(5, { ms: 300, deep: { ok: 3, total: 3 }, channels: 900, account: { status: 'Active', expires: 2_000_000_000 } })
  ]
  assert.deepEqual(sortResults(list, 'smart').map((r) => r.id), [3, 5, 2, 4, 1])
  assert.deepEqual(sortResults(list, 'speed').map((r) => r.id), [3, 5, 2, 4, 1])
  assert.deepEqual(sortResults(list, 'channels').map((r) => r.id), [5, 2, 3, 4, 1])
  assert.equal(activeLinksText(sortResults(list, 'smart')), 'http://h3/x\nhttp://h5/x\nhttp://h2/x')
  assert.equal(activeLinksText(sortResults(list, 'smart'), { partial: true }).split('\n').length, 4)
  assert.ok(toCsv(list).startsWith('\uFEFF"Durum"'))
})

import { headerLabel } from '../src/shared/m3u.ts'

test('kategori: tek tırnak, tırnaksız ve alternatif öznitelikler', () => {
  const r = parseM3U(`#EXTM3U
#EXTINF:-1 group-title='Spor Kanalları',A
http://h/1
#EXTINF:-1 group-title=Haber,B
http://h/2
#EXTINF:-1 tvg-group="Film",C
http://h/3
#EXTINF:-1 group="Çocuk",D
http://h/4
`)
  assert.deepEqual(r.items.map((i) => i.group), ['Spor Kanalları', 'Haber', 'Film', 'Çocuk'])
})

test('kategori: #EXTGRP bir sonrakine kadar geçerli', () => {
  const r = parseM3U(`#EXTM3U
#EXTGRP:Spor
#EXTINF:-1,A
http://h/1
#EXTINF:-1,B
http://h/2
#EXTGRP:Film
#EXTINF:-1,C
http://h/3
`)
  assert.deepEqual(r.items.map((i) => i.group), ['Spor', 'Spor', 'Film'])
})

test('kategori: başlık satırları kategori olur ve kanal sayılmaz', () => {
  assert.equal(headerLabel('=== SPOR ==='), 'SPOR')
  assert.equal(headerLabel('######## FİLM ########'), 'FİLM')
  assert.equal(headerLabel('----- Ulusal -----'), 'Ulusal')
  assert.equal(headerLabel('TRT 1'), null)
  assert.equal(headerLabel('---'), null)
  const r = parseM3U(`#EXTM3U
#EXTINF:-1,=== SPOR ===
http://h/x
#EXTINF:-1,Lig TV 1
http://h/1
#EXTINF:-1,Lig TV 2
http://h/2
#EXTINF:-1,### HABER ###
http://h/y
#EXTINF:-1,Haber 1
http://h/3
`)
  assert.equal(r.items.length, 3)
  assert.deepEqual(r.items.map((i) => i.group), ['SPOR', 'SPOR', 'HABER'])
})

test('kategori: ad önekinden türetme (grup bilgisi hiç yoksa)', () => {
  const lines = ['#EXTM3U']
  for (let i = 0; i < 8; i++) lines.push(`#EXTINF:-1,TR | Kanal ${i}`, `http://h/tr${i}`)
  for (let i = 0; i < 6; i++) lines.push(`#EXTINF:-1,[DE] Sender ${i}`, `http://h/de${i}`)
  for (let i = 0; i < 6; i++) lines.push(`#EXTINF:-1,Tek ${i}`, `http://h/x${i}`)
  const r = parseM3U(lines.join('\n'))
  const g = (n: string) => r.items.find((i) => i.name === n)!.group
  assert.equal(g('TR | Kanal 0'), 'TR')
  assert.equal(g('[DE] Sender 3'), 'DE')
  assert.equal(g('Tek 2'), 'Diğer')
})

test('kategori: açık grup varsa türetme yapılmaz', () => {
  const lines = ['#EXTM3U']
  for (let i = 0; i < 30; i++) lines.push(`#EXTINF:-1 group-title="Ulusal",TR | Kanal ${i}`, `http://h/${i}`)
  const r = parseM3U(lines.join('\n'))
  assert.ok(r.items.every((i) => i.group === 'Ulusal'))
})

import { fnv1a } from '../src/shared/hash.ts'

test('özet: deterministik ve ayırt edici', () => {
  assert.equal(fnv1a('http://h/live/1.ts'), fnv1a('http://h/live/1.ts'))
  assert.notEqual(fnv1a('http://h/live/1.ts'), fnv1a('http://h/live/2.ts'))
  assert.equal(fnv1a('').length, 8)
})
