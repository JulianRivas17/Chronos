// Runs before the UI, in an isolated world. It exposes a small, fixed API on window.desktop:
// the UI never gets ipcRenderer, Node.js or Electron itself.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { DesktopApi, MenuCommand } from '../src/desktop'

const api: DesktopApi = {
  exportCsv: (fileName, content) => ipcRenderer.invoke('export-csv', fileName, content),
  notify: (title, body) => ipcRenderer.send('notify', title, body),
  setTodayHours: (hours) => ipcRenderer.send('set-today-hours', hours),
  setLanguage: (language) => ipcRenderer.send('set-language', language),
  onMenuCommand: (callback) => {
    const listener = (_event: IpcRendererEvent, command: MenuCommand) => callback(command)
    ipcRenderer.on('menu-command', listener)
    return () => ipcRenderer.removeListener('menu-command', listener)
  }
}

contextBridge.exposeInMainWorld('desktop', api)
