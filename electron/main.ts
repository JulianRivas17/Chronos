// Electron main process: owns the window, the native menu, the tray, notifications and the
// file system. The UI asks for these through the preload bridge; every request is checked here.
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  shell,
  Tray,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type MenuItemConstructorOptions
} from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import iconPath from '../resources/icon.png?asset'
import type { Language, MenuCommand } from '../src/desktop'

const REPOSITORY_URL = 'https://github.com/JulianRivas17/Chronos'
const MAX_CSV_LENGTH = 1_000_000
const MAX_NOTIFICATION_LENGTH = 300

/** The timesheet allows at most this many hours in a day. */
const MAX_DAILY_HOURS = 24

// The dev server URL is honored only while developing: a packaged app always loads its own file.
const DEV_URL = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL
const PAGE_FILE = join(import.meta.dirname, '../renderer/index.html')
const PAGE_URL = pathToFileURL(PAGE_FILE).href

const labels = {
  en: {
    file: 'File',
    save: 'Save week',
    export: 'Export week to CSV…',
    quit: 'Quit',
    view: 'View',
    previousWeek: 'Previous week',
    thisWeek: 'This week',
    nextWeek: 'Next week',
    help: 'Help',
    repository: 'Source code on GitHub',
    about: 'About Chronos',
    aboutDetail: 'A demo timesheet app built with Electron and Supabase.',
    today: (hours: number) => `Today: ${hours} h`,
    show: 'Show Chronos',
    hide: 'Hide Chronos'
  },
  es: {
    file: 'Archivo',
    save: 'Guardar semana',
    export: 'Exportar semana a CSV…',
    quit: 'Salir',
    view: 'Ver',
    previousWeek: 'Semana anterior',
    thisWeek: 'Esta semana',
    nextWeek: 'Semana siguiente',
    help: 'Ayuda',
    repository: 'Código fuente en GitHub',
    about: 'Acerca de Chronos',
    aboutDetail: 'Una app demo de registro de horas hecha con Electron y Supabase.',
    today: (hours: number) => `Hoy: ${hours} h`,
    show: 'Mostrar Chronos',
    hide: 'Ocultar Chronos'
  }
}

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let language: Language = 'es'
let todayHours = 0
let quitting = false

// ---------------------------------------------------------------- Window

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 760,
    minHeight: 560,
    show: false,
    icon: iconPath,
    title: 'Chronos',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/preload.cjs'),
      // The UI runs like a web page: no Node.js, isolated from the preload, OS-level sandbox.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  window.once('ready-to-show', () => window.show())

  // Never open new windows or navigate away from the app: links to the outside go to the browser.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault()
  })

  // Closing hides to the tray; quitting comes from the menu or the tray.
  window.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    window.hide()
    updateTray()
  })
  window.on('show', updateTray)
  window.on('hide', updateTray)
  // Windows logoff or shutdown: let the window close instead of hiding to the tray.
  window.on('session-end', () => {
    quitting = true
  })

  // If the page fails to load or crashes, show the window anyway instead of an invisible app.
  window.webContents.on('did-fail-load', () => window.show())
  window.webContents.on('render-process-gone', () => window.reload())

  if (DEV_URL) {
    window.loadURL(DEV_URL)
  } else {
    window.loadFile(PAGE_FILE)
  }
  return window
}

function showWindow() {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

/** True only for the app's own page: the dev server, or exactly its index.html file. */
function isAppUrl(url: string): boolean {
  if (DEV_URL) return url.startsWith(DEV_URL)
  return url.split(/[?#]/)[0] === PAGE_URL
}

// ------------------------------------------------------------ Native menu

function sendCommand(command: MenuCommand) {
  showWindow()
  mainWindow?.webContents.send('menu-command', command)
}

function buildMenu() {
  const l = labels[language]
  const template: MenuItemConstructorOptions[] = [
    {
      label: l.file,
      submenu: [
        { label: l.save, accelerator: 'CmdOrCtrl+S', click: () => sendCommand('save') },
        { label: l.export, accelerator: 'CmdOrCtrl+E', click: () => sendCommand('export') },
        { type: 'separator' },
        { label: l.quit, accelerator: 'CmdOrCtrl+Q', click: () => app.quit() }
      ]
    },
    {
      label: l.view,
      submenu: [
        {
          label: l.previousWeek,
          accelerator: 'Alt+Left',
          click: () => sendCommand('previous-week')
        },
        { label: l.thisWeek, accelerator: 'Alt+Home', click: () => sendCommand('this-week') },
        { label: l.nextWeek, accelerator: 'Alt+Right', click: () => sendCommand('next-week') },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        // Developer tools only while developing.
        ...(app.isPackaged
          ? []
          : ([{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }] as const))
      ]
    },
    {
      label: l.help,
      submenu: [
        { label: l.repository, click: () => shell.openExternal(REPOSITORY_URL) },
        { label: l.about, click: showAbout }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function showAbout() {
  const l = labels[language]
  const { electron, chrome, node } = process.versions
  dialog.showMessageBox({
    type: 'info',
    icon: nativeImage.createFromPath(iconPath),
    title: l.about,
    message: 'Chronos',
    detail: `${l.aboutDetail}\n\nElectron ${electron}\nChromium ${chrome}\nNode.js ${node}`
  })
}

// ------------------------------------------------------------------- Tray

function createTray() {
  tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }))
  tray.on('click', showWindow)
  updateTray()
}

function updateTray() {
  if (!tray) return
  const l = labels[language]
  const visible = mainWindow?.isVisible() ?? false
  tray.setToolTip(`Chronos · ${l.today(todayHours)}`)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: l.today(todayHours), enabled: false },
      { type: 'separator' },
      {
        label: visible ? l.hide : l.show,
        click: () => (visible ? mainWindow?.hide() : showWindow())
      },
      { label: l.quit, click: () => app.quit() }
    ])
  )
}

// -------------------------------------------------------------------- IPC

/** Only the app's own page may talk to the main process. */
function fromApp(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return isAppUrl(event.senderFrame?.url ?? '')
}

/** Keeps only letters, digits, dots, dashes and underscores, and ends in .csv. */
function safeFileName(name: string): string {
  const base =
    name
      .replace(/[^\w.-]/g, '_')
      .replace(/\.csv$/i, '')
      .slice(0, 80) || 'timesheet'
  return `${base}.csv`
}

function registerIpc() {
  ipcMain.handle('export-csv', async (event, fileName: unknown, content: unknown) => {
    if (!fromApp(event) || typeof fileName !== 'string' || typeof content !== 'string') return false
    if (content.length > MAX_CSV_LENGTH) throw new Error('The CSV is too large.')
    const options = {
      defaultPath: join(app.getPath('documents'), safeFileName(fileName)),
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    }
    const { canceled, filePath } = mainWindow
      ? await dialog.showSaveDialog(mainWindow, options)
      : await dialog.showSaveDialog(options)
    if (canceled || !filePath) return false
    // The BOM makes Excel read the file as UTF-8, so accents show correctly.
    await writeFile(filePath, `﻿${content}`, 'utf8')
    return true
  })

  ipcMain.on('notify', (event, title: unknown, body: unknown) => {
    if (!fromApp(event) || typeof title !== 'string' || typeof body !== 'string') return
    if (!Notification.isSupported()) return
    new Notification({
      title: title.slice(0, MAX_NOTIFICATION_LENGTH),
      body: body.slice(0, MAX_NOTIFICATION_LENGTH),
      icon: iconPath
    }).show()
  })

  ipcMain.on('set-today-hours', (event, hours: unknown) => {
    if (!fromApp(event) || typeof hours !== 'number' || !Number.isFinite(hours)) return
    todayHours = Math.min(Math.max(hours, 0), MAX_DAILY_HOURS)
    updateTray()
  })

  ipcMain.on('set-language', (event, next: unknown) => {
    if (!fromApp(event) || (next !== 'es' && next !== 'en')) return
    language = next
    buildMenu()
    updateTray()
  })
}

// -------------------------------------------------------------- Lifecycle

// One instance only: opening the app again brings the existing window back.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)
  app.on('before-quit', () => {
    quitting = true
  })

  app.whenReady().then(() => {
    // Windows shows this name on notifications.
    app.setAppUserModelId('com.chronos.app')
    registerIpc()
    buildMenu()
    mainWindow = createWindow()
    createTray()
  })

  app.on('activate', showWindow)
}
