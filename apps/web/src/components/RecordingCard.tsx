import { Link } from '@tanstack/react-router'
import type { Recording } from '../api/recordings'
import { formatBytes, formatContentType, formatRelativeDate } from '../lib/format'
import StatusBadge from './StatusBadge'

export default function RecordingCard({ recording }: { recording: Recording }) {
  return (
    <Link
      to="/recordings/$recordingId"
      params={{ recordingId: recording.id }}
      className="recording-card"
    >
      <div className="recording-card-main">
        <span className="recording-card-title">
          {recording.title ?? recording.fileName}
        </span>
        <span className="recording-card-meta">
          <span>{formatBytes(recording.fileSizeBytes)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatContentType(recording.contentType)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatRelativeDate(recording.createdAt)}</span>
        </span>
      </div>
      <div className="recording-card-right">
        <StatusBadge status={recording.status} />
      </div>
    </Link>
  )
}
