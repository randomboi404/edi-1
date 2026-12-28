export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const RATE_LIMIT_COUNT = 10
export const RATE_LIMIT_WINDOW_SEC = 60

/**
 * Format a byte count into a human-readable file size string.
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** idx
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`
}

/**
 * Format an ISO timestamp or epoch ms into a concise relative/local string.
 */
export function formatTimestamp(ts) {
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return 'Just now'
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSec < 10) return 'Just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/**
 * Extract a file ID from either a raw ID or a full URL containing /files/<id> or ?file=<id>.
 */
export function extractFileRef(rawInput) {
  const trimmed = (rawInput || '').trim()
  if (!trimmed) return { id: '', key: '' }

  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed)
      const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''))
      const key = (hashParams.get('key') || '').trim()
      const queryId = url.searchParams.get('file')
      if (queryId) return { id: queryId.trim(), key }
      const match = url.pathname.match(/\/files\/([^/]+)\/?$/)
      if (match) return { id: decodeURIComponent(match[1]), key }
    }
  } catch {
    // Fall through to simple path parsing.
  }

  const [beforeHash, hashPart = ''] = trimmed.split('#')
  const key = (new URLSearchParams(hashPart).get('key') || '').trim()
  const pathMatch = beforeHash.match(/\/files\/([^/?#]+)/)
  if (pathMatch) return { id: decodeURIComponent(pathMatch[1]), key }

  return { id: beforeHash.trim(), key }
}

export function extractFileId(rawInput) {
  return extractFileRef(rawInput).id
}

const TEXT_MIME_TYPES = new Set([
  'application/json',
  'application/ld+json',
  'application/xml',
  'application/javascript',
  'application/x-javascript',
  'application/typescript',
  'application/x-sh',
  'application/x-yaml',
  'application/yaml',
  'application/toml',
  'application/sql',
])

/**
 * Categorize a MIME type for choosing the right preview renderer and badge.
 */
export function getFileCategory(contentType) {
  const mime = (contentType || '').split(';')[0].trim().toLowerCase()
  if (!mime || mime === 'application/octet-stream') return 'binary'
  if (mime === 'image/svg+xml') return 'svg'
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('text/') || TEXT_MIME_TYPES.has(mime) || mime.endsWith('+json') || mime.endsWith('+xml')) {
    return 'text'
  }
  return 'binary'
}

/**
 * Normalize a user-supplied backend base URL by stripping trailing slashes.
 */
export function normalizeApiBaseUrl(url) {
  const cleaned = (url || '').trim().replace(/\/+$/, '')
  return cleaned || (import.meta.env.DEV ? '/api' : 'https://edi-1.onrender.com')
}

/**
 * Convert a relative endpoint path into an absolute URL using the active origin.
 */
export function toAbsoluteUrl(url) {
  if (!url) return ''
  if (url.startsWith('/') && typeof window !== 'undefined') {
    return `${window.location.origin}${url}`
  }
  return url
}
