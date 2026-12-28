import { useCallback, useEffect, useState } from 'react'
import {
  IconMoon,
  IconSettings,
  IconSun,
  IconVault,
} from './components/Icons'
import PreviewPanel from './components/PreviewPanel'
import RecentFilesPanel from './components/RecentFilesPanel'
import UploadPanel from './components/UploadPanel'
import { DEFAULT_API_BASE_URL } from './utils/api'
import { normalizeApiBaseUrl } from './utils/format'
import './App.css'

const HISTORY_STORAGE_KEY = 'edi_vault_recent_files_v1'
const API_URL_STORAGE_KEY = 'edi_vault_api_url_v1'
const THEME_STORAGE_KEY = 'edi_vault_theme_v1'

function loadStoredHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function loadInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Ignore storage read failure.
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

function readFileIdFromUrl() {
  if (typeof window === 'undefined') return ''
  const params = new URLSearchParams(window.location.search)
  return (params.get('file') || '').trim()
}

export default function App() {
  const [recentFiles, setRecentFiles] = useState(loadStoredHistory)
  const [selectedId, setSelectedId] = useState(readFileIdFromUrl)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [apiBaseUrl, setApiBaseUrl] = useState(() => {
    try {
      const saved = localStorage.getItem(API_URL_STORAGE_KEY)
      return saved ? normalizeApiBaseUrl(saved) : DEFAULT_API_BASE_URL
    } catch {
      return DEFAULT_API_BASE_URL
    }
  })
  const [apiDraft, setApiDraft] = useState(apiBaseUrl)
  const [showSettings, setShowSettings] = useState(false)
  const [theme, setTheme] = useState(loadInitialTheme)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage write failure.
    }
  }, [theme])

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(recentFiles))
    } catch {
      // Ignore storage write failure.
    }
  }, [recentFiles])

  useEffect(() => {
    const handlePopState = () => {
      setSelectedId(readFileIdFromUrl())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const selectFile = useCallback((id) => {
    const trimmed = (id || '').trim()
    setSelectedId(trimmed)
    setPreviewNonce((n) => n + 1)
    const url = new URL(window.location.href)
    if (trimmed) {
      url.searchParams.set('file', trimmed)
    } else {
      url.searchParams.delete('file')
    }
    window.history.replaceState({}, '', url)
  }, [])

  const handleUploadSuccess = useCallback(
    (entry) => {
      setRecentFiles((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 50))
      selectFile(entry.id)
    },
    [selectFile],
  )

  const handleRemoveFile = (id) => {
    setRecentFiles((prev) => prev.filter((item) => item.id !== id))
    if (selectedId === id) {
      selectFile('')
    }
  }

  const handleClearHistory = () => {
    setRecentFiles([])
  }

  const handleSaveApiUrl = (event) => {
    event.preventDefault()
    const normalized = normalizeApiBaseUrl(apiDraft)
    setApiBaseUrl(normalized)
    setApiDraft(normalized)
    try {
      localStorage.setItem(API_URL_STORAGE_KEY, normalized)
    } catch {
      // Ignore storage write failure.
    }
    setShowSettings(false)
  }

  const handleResetApiUrl = () => {
    setApiBaseUrl(DEFAULT_API_BASE_URL)
    setApiDraft(DEFAULT_API_BASE_URL)
    try {
      localStorage.removeItem(API_URL_STORAGE_KEY)
    } catch {
      // Ignore storage write failure.
    }
    setShowSettings(false)
  }

  const knownFile = recentFiles.find((item) => item.id === selectedId) || null

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">
              <IconVault className="icon-md" />
            </div>
            <div>
              <h1 className="brand-title">EDI Vault</h1>
              <p className="brand-subtitle">Instant file drop, retrieval &amp; in-browser preview</p>
            </div>
          </div>

          <div className="topbar-controls">
            <button
              type="button"
              className={`endpoint-pill ${showSettings ? 'endpoint-pill-active' : ''}`}
              onClick={() => {
                setApiDraft(apiBaseUrl)
                setShowSettings((prev) => !prev)
              }}
              aria-expanded={showSettings}
              title="Configure backend API URL"
            >
              <IconSettings className="icon-xs" />
              <span className="endpoint-text">{apiBaseUrl}</span>
            </button>

            <button
              type="button"
              className="icon-btn theme-btn"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <IconSun className="icon-sm" /> : <IconMoon className="icon-sm" />}
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="settings-drawer">
            <form className="settings-form" onSubmit={handleSaveApiUrl}>
              <label className="settings-label" htmlFor="api-url-input">
                FastAPI Backend URL
              </label>
              <input
                id="api-url-input"
                type="text"
                className="input input-sm settings-input"
                value={apiDraft}
                onChange={(event) => setApiDraft(event.target.value)}
                placeholder="/api or http://localhost:8000"
                required
              />
              <button type="submit" className="btn btn-sm btn-primary">
                Save
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={handleResetApiUrl}>
                Reset
              </button>
            </form>
          </div>
        )}
      </header>

      <main className="workspace">
        <div className="column-primary">
          <UploadPanel apiBaseUrl={apiBaseUrl} onUploadSuccess={handleUploadSuccess} />
          <RecentFilesPanel
            files={recentFiles}
            selectedId={selectedId}
            apiBaseUrl={apiBaseUrl}
            onSelectFile={selectFile}
            onRemoveFile={handleRemoveFile}
            onClearHistory={handleClearHistory}
          />
        </div>

        <div className="column-secondary">
          <PreviewPanel
            key={`${selectedId}-${previewNonce}-${apiBaseUrl}`}
            apiBaseUrl={apiBaseUrl}
            selectedId={selectedId}
            knownFile={knownFile}
            onSelectId={selectFile}
          />
        </div>
      </main>

      <footer className="footer">
        <span>Connected to FastAPI endpoints <code>POST /upload</code> &amp; <code>GET /files/&#123;name&#125;</code></span>
        <span>PostgreSQL BYTEA Storage · 10 MB limit · 10 uploads/min</span>
      </footer>
    </div>
  )
}
