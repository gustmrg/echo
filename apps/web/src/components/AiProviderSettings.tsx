import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  aiSettingsQueryKey,
  deleteProviderKey,
  getAiSettings,
  saveProviderKey,
  updateAiSettings,
  type AiProvider,
  type AiProviderId,
  type AiSelection,
  type AiSettings,
} from '../api/settings'
import { Button, IconAlert, IconCheck, IconTrash, Spinner } from './ui'

const cardStyle = { display: 'flex', flexDirection: 'column', gap: 12, padding: 16 } as const
const inputStyle = { paddingLeft: 14 } as const
const errorStyle = { margin: 0, color: 'var(--danger)', fontSize: 12.5 } as const

export default function AiProviderSettings() {
  const queryClient = useQueryClient()
  const settings = useQuery({ queryKey: aiSettingsQueryKey, queryFn: getAiSettings })
  const apply = (next: AiSettings) => queryClient.setQueryData(aiSettingsQueryKey, next)

  if (settings.isPending) {
    return (
      <section className="glass-card" style={cardStyle}>
        <Spinner label="Loading AI settings" />
      </section>
    )
  }
  if (settings.isError) {
    return (
      <section className="glass-card" style={cardStyle}>
        <p style={errorStyle}>{settings.error.message}</p>
      </section>
    )
  }

  const data = settings.data
  return (
    <>
      <section className="glass-card" style={cardStyle} aria-labelledby="ai-keys-title">
        <div>
          <p className="eyebrow">Bring your own key</p>
          <strong id="ai-keys-title" style={{ fontSize: 15 }}>AI provider keys</strong>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
            Keys are encrypted on the server and never shown again. Without a key, Echo uses the
            server&apos;s default provider, if one is configured.
          </p>
        </div>
        {!data.keyStorageAvailable && (
          <p role="alert" style={{ ...errorStyle, display: 'flex', gap: 8, alignItems: 'center' }}>
            <IconAlert size={16} />
            The server has no PROVIDER_KEY_SECRET, so keys cannot be saved.
          </p>
        )}
        {data.providers.map((provider) => (
          <ProviderKeyRow
            key={provider.id}
            provider={provider}
            disabled={!data.keyStorageAvailable}
            onSaved={apply}
          />
        ))}
      </section>

      <ModelSelection
        key={JSON.stringify([data.transcription, data.refinement])}
        settings={data}
        onSaved={apply}
      />
    </>
  )
}

function ProviderKeyRow({
  provider,
  disabled,
  onSaved,
}: {
  provider: AiProvider
  disabled: boolean
  onSaved: (settings: AiSettings) => void
}) {
  const [apiKey, setApiKey] = useState('')
  const save = useMutation({
    mutationFn: () => saveProviderKey(provider.id, apiKey.trim()),
    onSuccess: (settings) => {
      setApiKey('')
      onSaved(settings)
    },
  })
  const remove = useMutation({ mutationFn: () => deleteProviderKey(provider.id), onSuccess: onSaved })
  const error = save.error ?? remove.error

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (apiKey.trim()) save.mutate()
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <label htmlFor={`key-${provider.id}`} style={{ fontWeight: 700, fontSize: 14 }}>
          {provider.name}
        </label>
        <span className={`status-chip ${provider.hasKey ? 'success' : 'accent'}`}>
          <span className="dot" aria-hidden="true" />
          {provider.hasKey ? `Key saved ••••${provider.keyHint}` : 'No key'}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          id={`key-${provider.id}`}
          className="glass-input"
          style={{ ...inputStyle, flex: '1 1 200px' }}
          type="password"
          autoComplete="off"
          placeholder={provider.hasKey ? 'Replace key' : 'Paste API key'}
          value={apiKey}
          disabled={disabled || save.isPending}
          onChange={(event) => setApiKey(event.target.value)}
        />
        <Button type="submit" size="sm" disabled={disabled || !apiKey.trim() || save.isPending}>
          {save.isPending ? <Spinner /> : 'Save'}
        </Button>
        {provider.hasKey && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remove ${provider.name} key`}
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            <IconTrash size={14} />
          </Button>
        )}
      </div>
      {error && <p style={errorStyle}>{error.message}</p>}
    </form>
  )
}

function ModelSelection({
  settings,
  onSaved,
}: {
  settings: AiSettings
  onSaved: (settings: AiSettings) => void
}) {
  const [transcription, setTranscription] = useState(settings.transcription)
  const [refinement, setRefinement] = useState(settings.refinement)
  const save = useMutation({
    mutationFn: () => updateAiSettings(transcription, refinement),
    onSuccess: onSaved,
  })
  const withKeys = settings.providers.filter((p) => p.hasKey)

  return (
    <section className="glass-card" style={cardStyle} aria-labelledby="ai-models-title">
      <div>
        <p className="eyebrow">Per task</p>
        <strong id="ai-models-title" style={{ fontSize: 15 }}>Providers and models</strong>
        <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13 }}>
          Changes apply to the next job, including retries. Leave the model empty for the provider default.
        </p>
      </div>
      <SelectionFields
        label="Transcription"
        value={transcription}
        providers={withKeys}
        defaultModel={(p) => p.defaultTranscriptionModel}
        onChange={setTranscription}
      />
      <SelectionFields
        label="AI refinement"
        value={refinement}
        providers={withKeys}
        defaultModel={(p) => p.defaultRefinementModel}
        onChange={setRefinement}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? <Spinner /> : 'Save selection'}
        </Button>
        {save.isSuccess && (
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: 'var(--success)', fontSize: 12.5 }}>
            <IconCheck size={14} /> Saved
          </span>
        )}
      </div>
      {save.error && <p style={errorStyle}>{save.error.message}</p>}
    </section>
  )
}

function SelectionFields({
  label,
  value,
  providers,
  defaultModel,
  onChange,
}: {
  label: string
  value: AiSelection
  providers: AiProvider[]
  defaultModel: (provider: AiProvider) => string
  onChange: (selection: AiSelection) => void
}) {
  const selected = providers.find((p) => p.id === value.provider)
  const id = label.toLowerCase().replace(/\s+/g, '-')

  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <legend style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6 }}>{label}</legend>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <span className="glass-select-wrap">
          <select
            aria-label={`${label} provider`}
            className="glass-select"
            value={value.provider ?? ''}
            onChange={(event) =>
              onChange({ provider: (event.target.value || null) as AiProviderId | null, model: null })
            }
          >
            <option value="">Server default</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </span>
        <input
          id={`${id}-model`}
          aria-label={`${label} model`}
          className="glass-input"
          style={{ ...inputStyle, flex: '1 1 200px' }}
          placeholder={selected ? defaultModel(selected) : 'Uses the server configuration'}
          disabled={!selected}
          value={value.model ?? ''}
          onChange={(event) => onChange({ ...value, model: event.target.value || null })}
        />
      </div>
    </fieldset>
  )
}
