import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/api'

const call = (channel: string) => (...args: unknown[]) => ipcRenderer.invoke(channel, ...args)

const api: Api = {
  getProfiles: call('profiles:get') as Api['getProfiles'],
  saveProfile: call('profiles:save') as Api['saveProfile'],
  deleteProfile: call('profiles:delete') as Api['deleteProfile'],
  pickM3UFile: call('dialog:m3u') as Api['pickM3UFile'],
  getPlaylistText: call('playlist:text') as Api['getPlaylistText'],
  loadXtream: call('xtream:load') as Api['loadXtream'],
  xtreamDetail: call('xtream:detail') as Api['xtreamDetail'],
  resolveUrl: call('stream:resolve') as Api['resolveUrl'],
  loadEpg: call('epg:load') as Api['loadEpg'],
  epgNowNext: call('epg:now') as Api['epgNowNext'],
  getSettings: call('settings:get') as Api['getSettings'],
  setSettings: call('settings:set') as Api['setSettings'],
  getFavorites: call('fav:get') as Api['getFavorites'],
  toggleFavorite: call('fav:toggle') as Api['toggleFavorite'],
  getHistory: call('history:get') as Api['getHistory'],
  saveHistory: call('history:save') as Api['saveHistory'],
  removeHistory: call('history:remove') as Api['removeHistory'],
  clearCache: call('cache:clear') as Api['clearCache'],
  setMini: call('window:mini') as Api['setMini'],
  openExternal: call('player:external') as Api['openExternal'],
  relaunch: call('app:relaunch') as Api['relaunch'],
  startRecording: call('record:start') as Api['startRecording'],
  startDownload: call('download:start') as Api['startDownload'],
  stopRecording: call('record:stop') as Api['stopRecording'],
  listRecordings: call('record:list') as Api['listRecordings'],
  openRecording: call('record:open') as Api['openRecording'],
  showRecordingFolder: call('record:folder') as Api['showRecordingFolder'],
  deleteRecording: call('record:delete') as Api['deleteRecording'],
  pickFolder: call('dialog:folder') as Api['pickFolder'],
  epgRange: call('epg:range') as Api['epgRange'],
  catchupList: call('catchup:list') as Api['catchupList'],
  addSchedule: call('schedule:add') as Api['addSchedule'],
  listSchedules: call('schedule:list') as Api['listSchedules'],
  removeSchedule: call('schedule:remove') as Api['removeSchedule'],
  pinStatus: call('pin:status') as Api['pinStatus'],
  verifyPin: call('pin:verify') as Api['verifyPin'],
  setPin: call('pin:set') as Api['setPin'],
  removePin: call('pin:remove') as Api['removePin'],
  getLocks: call('locks:get') as Api['getLocks'],
  setLocks: call('locks:set') as Api['setLocks'],
  appVersion: call('app:version') as Api['appVersion'],
  updateStatus: call('update:status') as Api['updateStatus'],
  checkUpdate: call('update:check') as Api['checkUpdate'],
  downloadUpdate: call('update:download') as Api['downloadUpdate'],
  installUpdate: call('update:install') as Api['installUpdate'],
  proxyStart: call('proxy:start') as Api['proxyStart'],
  proxyStop: call('proxy:stop') as Api['proxyStop'],
  metrics: call('app:metrics') as Api['metrics'],
  startCheck: call('check:start') as Api['startCheck'],
  cancelCheck: call('check:cancel') as Api['cancelCheck'],
  openTextFile: call('file:openText') as Api['openTextFile'],
  saveTextFile: call('file:saveText') as Api['saveTextFile'],
  onCheckEvent: (cb) => {
    const h = (_e: unknown, ev: Parameters<typeof cb>[0]) => cb(ev)
    ipcRenderer.on('check:event', h)
    return () => ipcRenderer.removeListener('check:event', h)
  },
  getCachedPlaylist: call('playlist:cached') as Api['getCachedPlaylist'],
  getCachedContent: call('xtream:cached') as Api['getCachedContent'],
  onAutoRecord: (cb) => {
    const h = (_e: unknown, i: Parameters<typeof cb>[0]) => cb(i)
    ipcRenderer.on('record:auto', h)
    return () => ipcRenderer.removeListener('record:auto', h)
  },
  onUpdateStatus: (cb) => {
    const h = (_e: unknown, s: Parameters<typeof cb>[0]) => cb(s)
    ipcRenderer.on('update:status', h)
    return () => ipcRenderer.removeListener('update:status', h)
  }
}

contextBridge.exposeInMainWorld('api', api)
