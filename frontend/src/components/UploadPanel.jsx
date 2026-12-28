import { useCallback, useEffect, useRef, useState } from 'react'
import { uploadFileWithProgress } from '../utils/api'
import { encryptFile } from '../utils/crypto'
import {
  MAX_UPLOAD_BYTES,
  RATE_LIMIT_COUNT,
  RATE_LIMIT_WINDOW_SEC,
  formatBytes,
} from '../utils/format'
import { IconAlert, IconCheck, IconFile, IconTrash, IconUpload } from './Icons'

export default function UploadPanel({ apiBaseUrl, onUploadSuccess }) {
  const inputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)
  const [queue, setQueue] = useState([])

  const updateJob = useCallback((jobId, patch) => {
    setQueue((prev) => prev.map((item) => (item.id === jobId ? { ...item, ...patch } : item)))
  }, [])

  const processFiles = useCallback(
    async (fileList) => {
      const incoming = Array.from(fileList || []).filter(Boolean)
      if (incoming.length === 0) return

      const jobs = incoming.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name || 'pasted-file',
        size: file.size,
        type: file.type || 'application/octet-stream',
        progress: 0,
        status: 'queued',
        error: '',
        fileId: '',
      }))

      setQueue((prev) => [...jobs, ...prev].slice(0, 12))

      for (const job of jobs) {
        if (job.size === 0) {
          updateJob(job.id, { status: 'error', error: 'Empty files cannot be uploaded.' })
          continue
        }
        if (job.size > MAX_UPLOAD_BYTES) {
          updateJob(job.id, {
            status: 'error',
            error: `Exceeds ${formatBytes(MAX_UPLOAD_BYTES)} limit (${formatBytes(job.size)}).`,
          })
          continue
        }

        updateJob(job.id, { status: 'uploading', progress: 0 })
        try {
          const { encryptedFile, key } = await encryptFile(job.file)
          if (encryptedFile.size > MAX_UPLOAD_BYTES) {
            throw new Error(`Encrypted file exceeds ${formatBytes(MAX_UPLOAD_BYTES)} limit.`)
          }
          const result = await uploadFileWithProgress(apiBaseUrl, encryptedFile, (pct) => {
            updateJob(job.id, { progress: pct })
          })
          updateJob(job.id, { status: 'done', progress: 100, fileId: result.filename })
          onUploadSuccess({
            id: result.filename,
            key,
            originalName: job.name,
            size: job.size,
            contentType: job.type,
            uploadedAt: new Date().toISOString(),
          })
        } catch (err) {
          updateJob(job.id, {
            status: 'error',
            error: err instanceof Error ? err.message : 'Upload failed.',
          })
        }
      }
    },
    [apiBaseUrl, onUploadSuccess, updateJob],
  )

  useEffect(() => {
    const handlePaste = (event) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      const files = event.clipboardData?.files
      if (files && files.length > 0) {
        event.preventDefault()
        processFiles(files)
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [processFiles])

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    if (event.dataTransfer?.files?.length) {
      processFiles(event.dataTransfer.files)
    }
  }

  const handleDragOver = (event) => {
    event.preventDefault()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return
    setIsDragging(false)
  }

  const handleFileChange = (event) => {
    if (event.target.files?.length) {
      processFiles(event.target.files)
      event.target.value = ''
    }
  }

  const clearFinished = () => {
    setQueue((prev) => prev.filter((item) => item.status === 'uploading' || item.status === 'queued'))
  }

  const hasFinished = queue.some((item) => item.status === 'done' || item.status === 'error')

  return (
    <section className="card" aria-labelledby="upload-heading">
      <div className="card-header">
        <div>
          <h2 id="upload-heading">Upload Files</h2>
          <p className="card-subtitle">
            Drop files, browse from disk, or paste screenshots with <kbd>Ctrl+V</kbd>.
          </p>
        </div>
        <div className="limits-row" aria-label="Backend upload limits">
          <span className="pill">Max {formatBytes(MAX_UPLOAD_BYTES)}</span>
          <span className="pill">
            {RATE_LIMIT_COUNT} uploads / {RATE_LIMIT_WINDOW_SEC}s
          </span>
        </div>
      </div>

      <div
        className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
        role="button"
        tabIndex={0}
        aria-label="Drop files here or press Enter to choose files"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          className="sr-only"
          onChange={handleFileChange}
        />
        <div className="dropzone-icon-wrap">
          <IconUpload className="dropzone-icon" />
        </div>
        <div className="dropzone-copy">
          <span className="dropzone-title">
            {isDragging ? 'Release to upload' : 'Drop files here or click to browse'}
          </span>
          <span className="dropzone-hint">
            Encrypted in your browser before upload · Any file type up to{' '}
            {formatBytes(MAX_UPLOAD_BYTES)}
          </span>
        </div>
      </div>

      {queue.length > 0 && (
        <div className="queue-section">
          <div className="queue-header">
            <span className="section-label">Upload Queue ({queue.length})</span>
            {hasFinished && (
              <button type="button" className="text-btn" onClick={clearFinished}>
                Clear finished
              </button>
            )}
          </div>
          <ul className="queue-list">
            {queue.map((job) => (
              <li key={job.id} className={`queue-item queue-item-${job.status}`}>
                <div className="queue-item-main">
                  <div className="queue-item-title-row">
                    <IconFile className="icon-sm muted-icon" />
                    <span className="queue-name" title={job.name}>
                      {job.name}
                    </span>
                    <span className="queue-size">{formatBytes(job.size)}</span>
                  </div>

                  {job.status === 'uploading' && (
                    <div className="progress-track" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}>
                      <div className="progress-fill" style={{ width: `${job.progress}%` }} />
                    </div>
                  )}

                  {job.status === 'error' && (
                    <div className="inline-error">
                      <IconAlert className="icon-xs" />
                      <span>{job.error}</span>
                    </div>
                  )}

                  {job.status === 'done' && (
                    <div className="inline-success">
                      <IconCheck className="icon-xs" />
                      <span>
                        Uploaded as <code>{job.fileId}</code>
                      </span>
                    </div>
                  )}
                </div>

                <div className="queue-item-status">
                  {job.status === 'uploading' && <span className="status-pct">{job.progress}%</span>}
                  {job.status === 'queued' && <span className="badge">Queued</span>}
                  {(job.status === 'done' || job.status === 'error') && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Dismiss ${job.name}`}
                      onClick={() => setQueue((prev) => prev.filter((item) => item.id !== job.id))}
                    >
                      <IconTrash className="icon-xs" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
