export type OutputFormat = 'blog' | 'interview' | 'notes' | 'news'

export interface FormatInfo {
  id: OutputFormat
  name: string
  shortLabel: string
  description: string
}

export const FORMATS: FormatInfo[] = [
  {
    id: 'blog',
    name: 'Blog Post',
    shortLabel: 'Publishable article',
    description: 'Structured article with intro, flow, and conclusion while keeping your natural voice.',
  },
  {
    id: 'interview',
    name: 'Interview',
    shortLabel: 'Dialog & Q&A',
    description: 'Clean conversation format that preserves each speaker’s tone and personality.',
  },
  {
    id: 'notes',
    name: 'Notes',
    shortLabel: 'Organized points',
    description: 'Clear, scannable capture of key thoughts without forcing formal prose.',
  },
  {
    id: 'news',
    name: 'News Brief',
    shortLabel: 'Factual summary',
    description: 'Crisp highlights and bullet points arranged for quick reading.',
  },
]

export const FORMAT_LABELS: Record<OutputFormat, string> = {
  blog: 'Blog Post',
  interview: 'Interview',
  notes: 'Notes',
  news: 'News Brief',
}
