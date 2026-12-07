import type { RecordingStatus } from '../api/recordings'

const CONFIG: Record<RecordingStatus, { label: string; tone: string }> = {
  pending: { label: 'Queued', tone: 'warning' },
  transcribing: { label: 'Transcribing', tone: 'accent' },
  transcribed: { label: 'Ready to review', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}

export default function StatusBadge({ status }: { status: RecordingStatus }) {
  const { label, tone } = CONFIG[status]
  return (
    <span className={`status-chip ${tone}`}>
      <span className="dot" aria-hidden="true" />
      {label}
    </span>
  )
}
