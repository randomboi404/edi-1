import { useEffect, useState } from 'react'
import { fetchFileById, getDirectFileUrl } from '../utils/api'
import { extractFileId, formatBytes, getFileCategory, toAbsoluteUrl } from '../utils/format'
import {
  IconAlert,
  IconCheck,
  IconCopy,
  IconDownload,
  IconExternal,
  IconFile,
  IconSearch,
} from './Icons'

const MAX_INLINE_TEXT_CHARS = 120_000

export default function PreviewPanel({ apiBaseUrl, selectedId, knownFile, onSelectId }) {
  const [lookupInput, setLookupInput] = useState(selectedId || '')
  const [loading, setLoading] = useState(Boolean(selectedId))
  const [error, setError] = useState('')
  const [fileData, setFileData] = useState(null)
  const [objectUrl, setObjectUrl] = useState('')
  const [textContent, setTextContent] = useState('')
  const [prettyJson, setPrettyJson] = useState(true)
  const [showFullText, setShowFullText] = useState(false)
  const [imageDims, setImageDims] = useState(null)
  const [copiedKey, setCopiedKey] = useState('')

  useEffect(() => {
    if (!selectedId) {
      return undefined
    }

    const controller = new AbortController()
    let activeObjectUrl = ''

    const load = async () => {
      try {
        const result = await fetchFileById(apiBaseUrl, selectedId, controller.signal)
        if (controller.signal.aborted) return

        const category = getFileCategory(result.contentType)
        activeObjectUrl = URL.createObjectURL(result.blob)
        setObjectUrl(activeObjectUrl)
        setFileData({ ...result, category })

        if (category === 'text' || category === 'svg') {
          const text = await result.blob.text()
          if (!controller.signal.aborted) {
            setTextContent(text)
          }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return
        setFileData(null)
        setObjectUrl('')
        setError(err instanceof Error ? err.message : 'Unable to load file.')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    load()

    return () => {
      controller.abort()
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl)
      }
    }
  }, [apiBaseUrl, selectedId])

  const handleLookupSubmit = (event) => {
    event.preventDefault()
    const extracted = extractFileId(lookupInput)
    if (!extracted) return
    onSelectId(extracted)
  }

  const copyValue = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? '' : current))
      }, 1600)
    } catch {
      // Clipboard write unavailable.
    }
  }

  const downloadLoadedFile = () => {
    if (!objectUrl || !fileData) return
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = knownFile?.originalName || fileData.id
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  }

  const isJson = fileData?.contentType?.toLowerCase().includes('json')
  let renderedText = textContent
  let jsonValid = false
  if (isJson && textContent) {
    try {
      const parsed = JSON.parse(textContent)
      jsonValid = true
      if (prettyJson) {
        renderedText = JSON.stringify(parsed, null, 2)
      }
    } catch {
      jsonValid = false
    }
  }

  const isTextTruncated = !showFullText && renderedText.length > MAX_INLINE_TEXT_CHARS
  const displayedText = isTextTruncated
    ? `${renderedText.slice(0, MAX_INLINE_TEXT_CHARS)}\n\n... [Truncated for preview]`
    : renderedText

  const directUrl = selectedId ? getDirectFileUrl(apiBaseUrl, selectedId) : ''
  const absoluteDirectUrl = directUrl ? toAbsoluteUrl(directUrl) : ''
  const shareUrl = selectedId
    ? `${window.location.origin}${window.location.pathname}?file=${encodeURIComponent(selectedId)}`
    : ''

  return (
    <section className="card preview-card" aria-labelledby="preview-heading">
      <div className="card-header">
        <div>
          <h2 id="preview-heading">Retrieve & Preview</h2>
          <p className="card-subtitle">
            Enter a file ID or paste a <code>/files/…</code> link to inspect or download.
          </p>
        </div>
      </div>

      <form className="lookup-form" onSubmit={handleLookupSubmit}>
        <div className="lookup-input-wrap">
          <IconSearch className="lookup-icon" />
          <input
            type="text"
            className="input lookup-input"
            placeholder="Paste file ID or /files/... link"
            value={lookupInput}
            onChange={(event) => setLookupInput(event.target.value)}
            aria-label="File ID or URL"
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={!lookupInput.trim() || loading}>
          {loading ? 'Loading…' : 'Fetch'}
        </button>
      </form>

      {!selectedId && !loading && !error && (
        <div className="empty-state preview-empty">
          <div className="empty-icon-circle">
            <IconFile className="icon-lg" />
          </div>
          <p className="empty-title">No file selected</p>
          <p className="empty-subtitle">
            Upload a file or paste a file ID above to preview images, videos, audio, PDFs, code, or download binaries.
          </p>
        </div>
      )}

      {loading && (
        <div className="loading-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>Fetching <code>{selectedId}</code> from backend…</p>
        </div>
      )}

      {error && !loading && (
        <div className="error-box" role="alert">
          <IconAlert className="icon-md" />
          <div>
            <strong>Could not load file</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {fileData && !loading && !error && (
        <div className="preview-loaded">
          <div className="preview-meta-bar">
            <div className="preview-meta-primary">
              <strong className="preview-filename">
                {knownFile?.originalName || fileData.id}
              </strong>
              <div className="meta-chips">
                <span className="pill">{fileData.contentType}</span>
                <span className="pill">{formatBytes(fileData.size)}</span>
                {imageDims && (
                  <span className="pill">
                    {imageDims.width} × {imageDims.height}
                  </span>
                )}
              </div>
            </div>

            <div className="preview-actions">
              <button type="button" className="btn btn-sm btn-primary" onClick={downloadLoadedFile}>
                <IconDownload className="icon-xs" />
                <span>Download</span>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => copyValue('share', shareUrl)}
              >
                {copiedKey === 'share' ? (
                  <IconCheck className="icon-xs success-icon" />
                ) : (
                  <IconCopy className="icon-xs" />
                )}
                <span>{copiedKey === 'share' ? 'Copied' : 'Share Link'}</span>
              </button>
              <a
                className="btn btn-sm btn-ghost"
                href={directUrl}
                target="_blank"
                rel="noreferrer"
                title="Open raw file in new tab"
              >
                <IconExternal className="icon-xs" />
                <span>Raw</span>
              </a>
            </div>
          </div>

          <div className="preview-stage">
            {(fileData.category === 'image' || fileData.category === 'svg') && (
              <div className="media-frame checkerboard">
                <img
                  src={objectUrl}
                  alt={knownFile?.originalName || fileData.id}
                  className="preview-image"
                  onLoad={(event) => {
                    setImageDims({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    })
                  }}
                />
              </div>
            )}

            {fileData.category === 'video' && (
              <div className="media-frame">
                <video src={objectUrl} controls className="preview-video">
                  Your browser does not support embedded video playback.
                </video>
              </div>
            )}

            {fileData.category === 'audio' && (
              <div className="audio-frame">
                <audio src={objectUrl} controls className="preview-audio">
                  Your browser does not support audio playback.
                </audio>
              </div>
            )}

            {fileData.category === 'pdf' && (
              <iframe
                src={objectUrl}
                title={knownFile?.originalName || fileData.id}
                className="preview-pdf"
              />
            )}

            {fileData.category === 'text' && (
              <div className="text-viewer">
                <div className="text-viewer-bar">
                  <span className="text-stats">
                    {textContent.split(/\r?\n/).length} lines · {textContent.length.toLocaleString()} chars
                  </span>
                  <div className="text-viewer-controls">
                    {jsonValid && (
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() => setPrettyJson((prev) => !prev)}
                      >
                        {prettyJson ? 'Raw JSON' : 'Format JSON'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => copyValue('text', renderedText)}
                    >
                      {copiedKey === 'text' ? 'Copied text' : 'Copy text'}
                    </button>
                  </div>
                </div>
                <pre className="code-block">
                  <code>{displayedText}</code>
                </pre>
                {isTextTruncated && (
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary show-more-btn"
                    onClick={() => setShowFullText(true)}
                  >
                    Show entire file ({formatBytes(fileData.size)})
                  </button>
                )}
              </div>
            )}

            {fileData.category === 'binary' && (
              <div className="binary-frame">
                <div className="empty-icon-circle">
                  <IconFile className="icon-lg" />
                </div>
                <p className="empty-title">Binary file ready for download</p>
                <p className="empty-subtitle">
                  No inline preview for <code>{fileData.contentType}</code> ({formatBytes(fileData.size)}).
                </p>
                <button type="button" className="btn btn-primary" onClick={downloadLoadedFile}>
                  <IconDownload className="icon-xs" />
                  <span>Download {knownFile?.originalName || fileData.id}</span>
                </button>
              </div>
            )}
          </div>

          <div className="preview-id-footer">
            <span className="section-label">Direct Endpoint</span>
            <div className="endpoint-copy-row">
              <code className="endpoint-code">{absoluteDirectUrl}</code>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => copyValue('direct', absoluteDirectUrl)}
              >
                {copiedKey === 'direct' ? (
                  <IconCheck className="icon-xs success-icon" />
                ) : (
                  <IconCopy className="icon-xs" />
                )}
                <span>{copiedKey === 'direct' ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
