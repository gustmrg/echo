type Stage = 'capture' | 'review' | 'refine'

const STEPS: { id: Stage; label: string; num: number }[] = [
  { id: 'capture', label: 'Capture', num: 1 },
  { id: 'review', label: 'Review', num: 2 },
  { id: 'refine', label: 'Refine', num: 3 },
]

export default function WorkflowSteps({ stage }: { stage: Stage }) {
  const activeIdx = STEPS.findIndex((s) => s.id === stage)
  return (
    <nav className="stepper" aria-label="Workflow steps">
      {STEPS.map((step, index) => {
        const cls =
          index < activeIdx ? 'done' : index === activeIdx ? 'active' : ''
        return (
          <span key={step.id} className={`step-pill ${cls}`}>
            <span>{index < activeIdx ? '✓' : step.num}</span>
            <span>{step.label}</span>
          </span>
        )
      })}
    </nav>
  )
}
