import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { useI18n } from '../i18n/I18nProvider'

export interface Option {
  value: string
  label: string
}

interface Props {
  options: Option[]
  selected: string[]
  onAdd: (value: string) => void
  onRemove: (value: string) => void
  /** Accessible name for the search input. */
  label: string
  placeholder?: string
}

/**
 * Chips for the selected options plus a searchable dropdown to add more.
 * Keyboard: type to filter, ↑/↓ to move, Enter to add, Backspace to remove the last chip, Escape to close.
 */
export function MultiSelect({ options, selected, onAdd, onRemove, label, placeholder }: Props) {
  const { t } = useI18n()
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  // In the order they were picked, so Backspace removes the most recent one.
  const selectedOptions = selected
    .map((value) => options.find((o) => o.value === value))
    .filter((o): o is Option => o !== undefined)
  const search = query.trim().toLowerCase()
  const available = options.filter(
    (o) => !selected.includes(o.value) && o.label.toLowerCase().includes(search)
  )
  const activeIndex = Math.max(0, Math.min(active, available.length - 1))
  const activeOption = open ? available[activeIndex] : undefined
  const listId = `${id}-list`
  const optionId = (value: string) => `${id}-option-${value}`

  function add(option: Option) {
    onAdd(option.value)
    setQuery('')
    setActive(0)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (!open) setOpen(true)
        else setActive(Math.min(activeIndex + 1, available.length - 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive(Math.max(activeIndex - 1, 0))
        break
      case 'Enter':
        if (activeOption) {
          event.preventDefault()
          add(activeOption)
        }
        break
      case 'Escape':
        setOpen(false)
        break
      case 'Backspace':
        if (query === '' && selectedOptions.length > 0) {
          onRemove(selectedOptions[selectedOptions.length - 1].value)
        }
        break
    }
  }

  return (
    <div
      className={open ? 'multiselect open' : 'multiselect'}
      onClick={() => {
        inputRef.current?.focus()
        setOpen(true)
      }}
    >
      {selectedOptions.map((option) => (
        <span key={option.value} className="chip">
          {option.label}
          <button
            type="button"
            className="chip-remove"
            aria-label={t('multiselect.remove', { name: option.label })}
            onClick={(e) => {
              e.stopPropagation()
              onRemove(option.value)
            }}
          >
            ×
          </button>
        </span>
      ))}

      <input
        ref={inputRef}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? optionId(activeOption.value) : undefined}
        value={query}
        placeholder={selectedOptions.length === 0 ? placeholder : ''}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => setOpen(false)}
      />

      {open && (
        <ul id={listId} role="listbox" className="multiselect-list">
          {available.length === 0 ? (
            <li className="multiselect-empty">{t('multiselect.noResults')}</li>
          ) : (
            available.map((option, i) => (
              <li
                key={option.value}
                id={optionId(option.value)}
                role="option"
                aria-selected={i === activeIndex}
                className={i === activeIndex ? 'active' : ''}
                // Keep focus in the input, so the list does not close before the click.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={(e) => {
                  e.stopPropagation()
                  add(option)
                }}
              >
                {option.label}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
