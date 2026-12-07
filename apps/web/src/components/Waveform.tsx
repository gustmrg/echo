const HEIGHTS = [30, 56, 82, 46, 94, 68, 100, 62, 84, 52, 74, 90, 58, 38, 66, 78, 42, 28]

export default function Waveform({ litCount = 11 }: { litCount?: number }) {
  return (
    <div className="waveform-bars" aria-hidden="true">
      {HEIGHTS.map((h, index) => (
        <span
          key={index}
          className="waveform-bar"
          style={{
            height: `${Math.round(h * 0.4)}px`,
            opacity: index < litCount ? 0.96 : 0.3,
          }}
        />
      ))}
    </div>
  )
}
