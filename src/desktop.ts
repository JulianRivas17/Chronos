/**
 * The bridge to the desktop shell (Electron), exposed by electron/preload.ts.
 * It is the only way the UI reaches the operating system, and only for these actions.
 * In a browser it does not exist, so every use goes through `desktop?.`.
 */

/** Languages of the native menu and tray. */
export type Language = 'es' | 'en'

/** Actions sent by the native menu. */
export type MenuCommand = 'save' | 'export' | 'previous-week' | 'this-week' | 'next-week'

export interface DesktopApi {
  /** Shows the native "Save as" dialog and writes the CSV. Resolves false if the user cancels. */
  exportCsv(fileName: string, content: string): Promise<boolean>
  /** Shows an operating system notification. */
  notify(title: string, body: string): void
  /** Today's saved hours, shown in the tray. */
  setTodayHours(hours: number): void
  /** Keeps the native menu and tray in the UI's language. */
  setLanguage(language: Language): void
  /** Runs the callback for each menu command. Returns a function that stops listening. */
  onMenuCommand(callback: (command: MenuCommand) => void): () => void
}

declare global {
  interface Window {
    desktop?: DesktopApi
  }
}

/** The desktop bridge, or undefined when the app runs in a browser. */
export const desktop: DesktopApi | undefined = window.desktop
