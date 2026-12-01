import type {
  CatchupEntry, Detail, EpgEntry, EpgNowNext, HistoryEntry, Item, Kind, PlayTarget, Profile, ProfileInput,
  AppMetrics, AutoRecordInfo, CheckEvent, CheckOpts, RecInfo, Schedule, Settings, UpdateStatus
} from './types'

export interface Api {
  getProfiles(): Promise<Profile[]>
  saveProfile(input: ProfileInput): Promise<Profile>
  deleteProfile(id: string): Promise<void>
  pickM3UFile(): Promise<{ path: string; name: string } | null>
  /** M3U profilinin ham metnini döndürür (URL veya yerel dosya) */
  getPlaylistText(profileId: string): Promise<string>
  /** Xtream içeriğini yükler */
  loadXtream(profileId: string, kind: Kind): Promise<Item[]>
  xtreamDetail(profileId: string, kind: 'vod' | 'series', id: number): Promise<Detail>
  resolveUrl(profileId: string, target: PlayTarget): Promise<string>
  loadEpg(profileId: string, fallbackUrl?: string): Promise<{ ok: boolean; channels: number; error?: string }>
  epgNowNext(tvgId: string): Promise<EpgNowNext>
  getSettings(): Promise<Settings>
  setSettings(s: Partial<Settings>): Promise<Settings>
  getFavorites(profileId: string): Promise<string[]>
  toggleFavorite(profileId: string, itemId: string): Promise<string[]>
  getHistory(profileId: string): Promise<HistoryEntry[]>
  saveHistory(entry: HistoryEntry): Promise<void>
  removeHistory(key: string): Promise<void>
  clearCache(): Promise<void>
  setMini(on: boolean): Promise<void>
  openExternal(url: string): Promise<{ ok: boolean; error?: string }>
  relaunch(): Promise<void>
  startRecording(url: string, title: string, minutes?: number): Promise<{ id: string; tailUrl?: string }>
  startDownload(profileId: string, target: PlayTarget, title: string, subdir?: string[]): Promise<{ id: string }>
  stopRecording(id: string): Promise<void>
  listRecordings(): Promise<RecInfo[]>
  openRecording(id: string): Promise<{ ok: boolean; error?: string }>
  showRecordingFolder(id?: string, kind?: 'record' | 'download'): Promise<void>
  deleteRecording(id: string): Promise<void>
  pickFolder(): Promise<string | null>
  epgRange(ids: string[], from: number, to: number): Promise<Record<string, EpgEntry[]>>
  catchupList(profileId: string, streamId: number): Promise<CatchupEntry[]>
  addSchedule(profileId: string, target: PlayTarget, title: string, startAt: number, minutes: number): Promise<Schedule>
  listSchedules(): Promise<Schedule[]>
  removeSchedule(id: string): Promise<void>
  pinStatus(): Promise<boolean>
  verifyPin(pin: string): Promise<boolean>
  setPin(pin: string, oldPin?: string): Promise<void>
  removePin(oldPin: string): Promise<void>
  getLocks(profileId: string): Promise<string[]>
  setLocks(profileId: string, groups: string[], pin?: string): Promise<void>
  appVersion(): Promise<string>
  updateStatus(): Promise<UpdateStatus>
  checkUpdate(): Promise<UpdateStatus>
  downloadUpdate(): Promise<void>
  installUpdate(): Promise<void>
  proxyStart(url: string, video: 'copy' | 'transcode', preSec: number): Promise<{ id: string; url: string }>
  proxyStop(id: string): Promise<void>
  metrics(): Promise<AppMetrics>
  startCheck(links: { url: string; label?: string }[], opts: CheckOpts): Promise<{ runId: string }>
  cancelCheck(runId: string): Promise<void>
  openTextFile(): Promise<string | null>
  saveTextFile(name: string, content: string): Promise<string | null>
  onCheckEvent(cb: (e: CheckEvent) => void): () => void
  getCachedPlaylist(profileId: string): Promise<string | null>
  getCachedContent(profileId: string, kind: Kind): Promise<Item[] | null>
  onAutoRecord(cb: (i: AutoRecordInfo) => void): () => void
  onUpdateStatus(cb: (s: UpdateStatus) => void): () => void
}

declare global {
  interface Window {
    api: Api
  }
}
