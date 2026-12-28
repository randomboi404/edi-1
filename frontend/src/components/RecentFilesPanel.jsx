import { useState } from 'react'
import { getDirectFileUrl } from '../utils/api'
import { formatBytes, formatTimestamp, getFileCategory, toAbsoluteUrl } from '../utils/format'
import {
  IconCheck,
  IconCopy,
  IconDownload,
  IconEye,
  IconTrash,
} from './Icons'

export default function RecentFilesPanel({
  files,
  selectedId,
  apiBaseUrl,
  onSelectFile,
  onRemoveFile,
  onClearHistory,
}) {
  const [copiedKey, setCopiedKey] = useState('')
  const [filter, setFilter] = useState('')

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? '' : current))
      }, 1600)
    } catch {
      // Fallback ignored if clipboard permission denied.
    }
  }

  const normalizedFilter = filter.trim().toLowerCase()
  const visibleFiles = normalizedFilter
    ? files.filter(
        (item) =>
          item.originalName.toLowerCase().includes(normalizedFilter) ||
          item.id.toLowerCase().includes(normalizedFilter) ||
          item.contentType.toLowerCase().includes(normalizedFilter),
      )
    : files

  return (
    <section className="card" aria-labelledby="history-heading">
      <div className="card-header">
        <div>
          <h2 id="history-heading">Recent Uploads</h2>
          <p className="card-subtitle">
            Saved in this browser ({files.length}). Files stay stored in PostgreSQL by ID.
          </p>
        </div>
        {files.length > 0 && (
          <button type="button" className="text-btn danger-text" onClick={onClearHistory}>
            Clear list
          </button>
        )}
      </div>

      {files.length > 3 && (
        <div className="filter-row">
          <input
            type="search"
            className="input input-sm"
            placeholder="Filter by filename, type, or ID..."
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            aria-label="Filter recent uploads"
          />
        </div>
      )}

      {files.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No uploads yet in this browser</p>
          <p className="empty-subtitle">
            Upload a file above to get its shareable ID and preview link, or look up an existing ID on the right.
          </p>
        </div>
      ) : visibleFiles.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No matching files</p>
          <p className="empty-subtitle">Try clearing the filter search.</p>
        </div>
      ) : (
        <ul className="history-list">
          {visibleFiles.map((item) => {
            const isSelected = selectedId === item.id
            const directUrl = getDirectFileUrl(apiBaseUrl, item.id)
            const viewerUrl = `${window.location.origin}${window.location.pathname}?file=${encodeURIComponent(item.id)}`
            const category = getFileCategory(item.contentType)

            return (
              <li key={item.id} className={`history-item ${isSelected ? 'history-item-active' : ''}`}>
                <div className="history-top">
                  <div className="history-title-group">
                    <span className={`type-badge type-${category}`}>{category.toUpperCase()}</span>
                    <span className="history-filename" title={item.originalName}>
                      {item.originalName}
                    </span>
                  </div>
                  <span className="history-meta">
                    {formatBytes(item.size)} · {formatTimestamp(item.uploadedAt)}
                  </span>
                </div>

                <div className="history-id-row">
                  <code className="id-chip" title={item.id}>
                    {item.id}
                  </code>
                  <span className="mime-label" title={item.contentType}>
                    {item.contentType}
                  </span>
                </div>

                <div className="history-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => onSelectFile(item.id)}
                  >
                    <IconEye className="icon-xs" />
                    <span>{isSelected ? 'Viewing' : 'Preview'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => copyText(`url-${item.id}`, toAbsoluteUrl(directUrl))}
                    title="Copy direct backend file URL"
                  >
                    {copiedKey === `url-${item.id}` ? (
                      <IconCheck className="icon-xs success-icon" />
                    ) : (
                      <IconCopy className="icon-xs" />
                    )}
                    <span>{copiedKey === `url-${item.id}` ? 'Copied URL' : 'Direct URL'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => copyText(`share-${item.id}`, viewerUrl)}
                    title="Copy shareable frontend viewer link"
                  >
                    {copiedKey === `share-${item.id}` ? (
                      <IconCheck className="icon-xs success-icon" />
                    ) : (
                      <IconCopy className="icon-xs" />
                    )}
                    <span>{copiedKey === `share-${item.id}` ? 'Copied Link' : 'Share Link'}</span>
                  </button>

                  <a
                    className="btn btn-sm btn-ghost"
                    href={directUrl}
                    download={item.originalName || item.id}
                    target="_blank"
                    rel="noreferrer"
                    title="Open or download raw file"
                  >
                    <IconDownload className="icon-xs" />
                    <span>Open</span>
                  </a>

                  <button
                    type="button"
                    className="icon-btn danger-hover"
                    aria-label={`Remove ${item.originalName} from recent list`}
                    title="Remove from browser history (does not delete from backend)"
                    onClick={() => onRemoveFile(item.id)}
                  >
                    <IconTrash className="icon-xs" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
