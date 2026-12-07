import type { FormatInfo } from '../lib/formats'

interface FormatCardProps {
  format: FormatInfo
  selected: boolean
  cached: boolean
  disabled: boolean
  onSelect: () => void
}

export default function FormatCard({
  format,
  selected,
  cached,
  disabled,
  onSelect,
}: FormatCardProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={`format-card ${selected ? 'selected' : ''}`}
      aria-pressed={selected}
    >
      <div className="format-card-head">
        <strong style={{ fontSize: 14 }}>{format.name}</strong>
        {cached && (
          <span className="status-chip success" style={{ padding: '2px 8px', fontSize: 10.5 }}>
            Generated
          </span>
        )}
      </div>
      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
        {format.description}
      </span>
    </button>
  )
}
