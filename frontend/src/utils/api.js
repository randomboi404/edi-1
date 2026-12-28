import { MAX_UPLOAD_BYTES, normalizeApiBaseUrl } from './format'

export const DEFAULT_API_BASE_URL = normalizeApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? '/api' : 'http://localhost:8000'),
)

/**
 * Build the direct backend download/view URL for a stored file ID.
 */
export function getDirectFileUrl(apiBaseUrl, fileId) {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/files/${encodeURIComponent(fileId)}`
}

/**
 * Map HTTP error codes from backend/main.py into clear user-facing messages.
 */
function parseErrorMessage(status, responseText, fallback) {
  let detail = ''
  try {
    const parsed = JSON.parse(responseText)
    if (parsed && typeof parsed.detail === 'string') {
      detail = parsed.detail
    }
  } catch {
    // Non-JSON response; ignore parse error.
  }

  if (status === 400) return detail || 'Cannot upload an empty file.'
  if (status === 413) return detail || 'File exceeds the 10 MB upload limit.'
  if (status === 429) return detail || 'Upload rate limit reached (10 files per minute). Please wait a moment.'
  if (status === 404) return detail || 'File not found.'
  if (status >= 500) return detail || 'Server error while reaching FastAPI backend or PostgreSQL storage.'
  return detail || fallback || `Request failed with status ${status}`
}

/**
 * Upload a File to POST /upload using XMLHttpRequest to expose real upload progress.
 */
export function uploadFileWithProgress(apiBaseUrl, file, onProgress) {
  if (!file) {
    return Promise.reject(new Error('No file selected.'))
  }
  if (file.size === 0) {
    return Promise.reject(new Error('Empty files cannot be uploaded.'))
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return Promise.reject(new Error('File exceeds the 10 MB limit.'))
  }

  const endpoint = `${normalizeApiBaseUrl(apiBaseUrl)}/upload`

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', endpoint)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.round((event.loaded / event.total) * 100)
        onProgress(pct)
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText)
          if (!data || !data.filename) {
            reject(new Error('Unexpected response from server: missing filename ID.'))
            return
          }
          resolve({ filename: data.filename })
        } catch {
          reject(new Error('Invalid JSON response from server.'))
        }
        return
      }
      reject(new Error(parseErrorMessage(xhr.status, xhr.responseText, 'Upload failed.')))
    }

    xhr.onerror = () => {
      reject(
        new Error(
          `Cannot reach backend at ${normalizeApiBaseUrl(apiBaseUrl)}. Make sure FastAPI and PostgreSQL are running.`,
        ),
      )
    }

    const formData = new FormData()
    formData.append('file', file, file.name)
    xhr.send(formData)
  })
}

/**
 * Fetch a stored file from GET /files/{name} as a Blob with metadata.
 */
export async function fetchFileById(apiBaseUrl, fileId, signal) {
  const url = getDirectFileUrl(apiBaseUrl, fileId)
  let response
  try {
    response = await fetch(url, { method: 'GET', signal })
  } catch (err) {
    if (err && err.name === 'AbortError') throw err
    throw new Error(
      `Cannot reach backend at ${normalizeApiBaseUrl(apiBaseUrl)}. Make sure FastAPI and PostgreSQL are running.`,
    )
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '')
    throw new Error(parseErrorMessage(response.status, text, 'Failed to fetch file.'))
  }

  const blob = await response.blob()
  const contentType = response.headers.get('content-type') || blob.type || 'application/octet-stream'

  return {
    id: fileId,
    url,
    blob,
    size: blob.size,
    contentType,
  }
}
