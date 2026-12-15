import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { useI18n } from '../i18n/I18nProvider'

interface ConfirmOptions {
  message: string
  confirmLabel?: string
  danger?: boolean
}

/** Resolves true when the user confirms, false when they cancel. */
type Confirm = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<Confirm | null>(null)

/**
 * A styled replacement for window.confirm.
 * Uses the native <dialog>, which traps focus, closes on Escape and restores focus on close.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const resolveRef = useRef<((answer: boolean) => void) | null>(null)
  const [options, setOptions] = useState<ConfirmOptions | null>(null)

  const confirm = useCallback<Confirm>((next) => {
    setOptions(next)
    return new Promise((resolve) => {
      resolveRef.current = resolve
    })
  }, [])

  useEffect(() => {
    if (!options) return
    dialogRef.current?.showModal()
    cancelRef.current?.focus()
  }, [options])

  function close(answer: boolean) {
    dialogRef.current?.close()
    resolveRef.current?.(answer)
    resolveRef.current = null
    setOptions(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <dialog
        ref={dialogRef}
        className="dialog"
        onCancel={(e) => {
          e.preventDefault()
          close(false)
        }}
        // A click on the backdrop lands on the <dialog> itself, not on its content.
        onClick={(e) => e.target === dialogRef.current && close(false)}
      >
        {options && (
          <div className="dialog-body">
            <p>{options.message}</p>
            <div className="dialog-actions">
              <button ref={cancelRef} className="secondary" onClick={() => close(false)}>
                {t('common.cancel')}
              </button>
              <button className={options.danger ? 'danger-solid' : ''} onClick={() => close(true)}>
                {options.confirmLabel ?? t('common.confirm')}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): Confirm {
  const context = useContext(ConfirmContext)
  if (!context) throw new Error('useConfirm must be used inside <ConfirmProvider>')
  return context
}
