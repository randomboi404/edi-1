import { useEffect, useState } from 'react'
import { fetchFileById } from '../utils/api'
import { buildShareUrl, decryptBlob } from '../utils/crypto'
import { extractFileRef, formatBytes, getFileCategory } from '../utils/format'
import {
  IconAlert,
  IconCheck,
  IconCopy,
  IconDownload,
  IconFile,
  IconSearch,
} from './Icons'

const MAX_INLINE_TEXT_CHARS = 120_000

export default function PreviewPanel({
  apiBaseUrl,
  selectedId,
  fileKey,
  autoDownload,
  knownFile,
  onSelectId,
}) {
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

        let resolvedBlob = result.blob
        let resolvedType = result.contentType
        let resolvedSize = result.size
        let resolvedName = knownFile?.originalName || result.id

        if (fileKey) {
          const decrypted = await decryptBlob(result.blob, fileKey)
          if (controller.signal.aborted) return
          resolvedBlob = decrypted.blob
          resolvedType = decrypted.contentType
          resolvedSize = decrypted.size
          resolvedName = decrypted.name || resolvedName
        }

        const category = getFileCategory(resolvedType)
        activeObjectUrl = URL.createObjectURL(resolvedBlob)
        setObjectUrl(activeObjectUrl)
        setFileData({
          ...result,
          blob: resolvedBlob,
          contentType: resolvedType,
          size: resolvedSize,
          originalName: resolvedName,
          category,
        })

        if (autoDownload) {
          const anchor = document.createElement('a')
          anchor.href = activeObjectUrl
          anchor.download = resolvedName
          document.body.appendChild(anchor)
          anchor.click()
          anchor.remove()
        }

        if (category === 'text' || category === 'svg') {
          const text = await resolvedBlob.text()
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
  }, [apiBaseUrl, selectedId, fileKey, autoDownload, knownFile?.originalName])

  const handleLookupSubmit = (event) => {
    event.preventDefault()
    const { id, key } = extractFileRef(lookupInput)
    if (!id) return
    onSelectId(id, key, Boolean(key))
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
    anchor.download = fileData.originalName || knownFile?.originalName || fileData.id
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

  const shareUrl = selectedId ? buildShareUrl(selectedId, fileKey) : ''

  return (
    <section className="card preview-card" aria-labelledby="preview-heading">
      <div className="card-header">
        <div>
          <h2 id="preview-heading">Retrieve &amp; Decrypt</h2>
          <p className="card-subtitle">
            Paste a share link to automatically decrypt and download, or enter a file ID.
          </p>
        </div>
      </div>

      <form className="lookup-form" onSubmit={handleLookupSubmit}>
        <div className="lookup-input-wrap">
          <IconSearch className="lookup-icon" />
          <input
            type="text"
            className="input lookup-input"
            placeholder="Paste share link or file ID"
            value={lookupInput}
            onChange={(event) => setLookupInput(event.target.value)}
            aria-label="Share link or file ID"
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
            Upload a file or paste a share link above to decrypt and preview images, videos, audio, PDFs, code, or download binaries.
          </p>
        </div>
      )}

      {loading && (
        <div className="loading-state" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>{fileKey ? 'Fetching & decrypting file…' : <>Fetching <code>{selectedId}</code>…</>}</p>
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
                {fileData.originalName || knownFile?.originalName || fileData.id}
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
            </div>
          </div>

          <div className="preview-stage">
            {(fileData.category === 'image' || fileData.category === 'svg') && (
              <div className="media-frame checkerboard">
                <img
                  src={objectUrl}
                  alt={fileData.originalName || knownFile?.originalName || fileData.id}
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
                title={fileData.originalName || knownFile?.originalName || fileData.id}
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
                  <span>Download {fileData.originalName || knownFile?.originalName || fileData.id}</span>
                </button>
              </div>
            )}
          </div>

          <div className="preview-id-footer">
            <span className="section-label">Share Link</span>
            <div className="endpoint-copy-row">
              <code className="endpoint-code">{shareUrl}</code>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => copyValue('share-footer', shareUrl)}
              >
                {copiedKey === 'share-footer' ? (
                  <IconCheck className="icon-xs success-icon" />
                ) : (
                  <IconCopy className="icon-xs" />
                )}
                <span>{copiedKey === 'share-footer' ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
