import { useCallback, useEffect, useState } from 'react'
import { IconMoon, IconSun, IconVault } from './components/Icons'
import PreviewPanel from './components/PreviewPanel'
import RecentFilesPanel from './components/RecentFilesPanel'
import UploadPanel from './components/UploadPanel'
import { DEFAULT_API_BASE_URL } from './utils/api'
import { parseKeyFromHash } from './utils/crypto'
import './App.css'

const HISTORY_STORAGE_KEY = 'ciphervault_recent_files_v1'
const THEME_STORAGE_KEY = 'ciphervault_theme_v1'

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

function readSelectionFromUrl() {
  if (typeof window === 'undefined') return { id: '', key: '' }
  const params = new URLSearchParams(window.location.search)
  return {
    id: (params.get('file') || '').trim(),
    key: parseKeyFromHash(window.location.hash),
  }
}

export default function App() {
  const initialSelection = readSelectionFromUrl()
  const [recentFiles, setRecentFiles] = useState(loadStoredHistory)
  const [selectedId, setSelectedId] = useState(initialSelection.id)
  const [selectedKey, setSelectedKey] = useState(initialSelection.key)
  const [autoDownload, setAutoDownload] = useState(Boolean(initialSelection.id && initialSelection.key))
  const [previewNonce, setPreviewNonce] = useState(0)
  const [theme, setTheme] = useState(loadInitialTheme)
  const apiBaseUrl = DEFAULT_API_BASE_URL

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
    const handleLocationChange = () => {
      const next = readSelectionFromUrl()
      setSelectedId(next.id)
      setSelectedKey(next.key)
      setAutoDownload(Boolean(next.id && next.key))
    }
    window.addEventListener('popstate', handleLocationChange)
    window.addEventListener('hashchange', handleLocationChange)
    return () => {
      window.removeEventListener('popstate', handleLocationChange)
      window.removeEventListener('hashchange', handleLocationChange)
    }
  }, [])

  const selectFile = useCallback((id, key = '', shouldAutoDownload = false) => {
    const trimmedId = (id || '').trim()
    const trimmedKey = (key || '').trim()
    setSelectedId(trimmedId)
    setSelectedKey(trimmedKey)
    setAutoDownload(shouldAutoDownload)
    setPreviewNonce((n) => n + 1)
    const url = new URL(window.location.href)
    if (trimmedId) {
      url.searchParams.set('file', trimmedId)
      url.hash = trimmedKey ? `key=${encodeURIComponent(trimmedKey)}` : ''
    } else {
      url.searchParams.delete('file')
      url.hash = ''
    }
    window.history.replaceState({}, '', url)
  }, [])

  const handleUploadSuccess = useCallback(
    (entry) => {
      setRecentFiles((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 50))
      selectFile(entry.id, entry.key || '', false)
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

  const knownFile = recentFiles.find((item) => item.id === selectedId) || null
  const activeKey = selectedKey || knownFile?.key || ''

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">
              <IconVault className="icon-md" />
            </div>
            <div>
              <h1 className="brand-title">CipherVault</h1>
              <p className="brand-subtitle">End-to-end encrypted file drop &amp; instant decryption</p>
            </div>
          </div>

          <div className="topbar-controls">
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
      </header>

      <main className="workspace">
        <div className="column-primary">
          <UploadPanel apiBaseUrl={apiBaseUrl} onUploadSuccess={handleUploadSuccess} />
          <RecentFilesPanel
            files={recentFiles}
            selectedId={selectedId}
            onSelectFile={selectFile}
            onRemoveFile={handleRemoveFile}
            onClearHistory={handleClearHistory}
          />
        </div>

        <div className="column-secondary">
          <PreviewPanel
            key={`${selectedId}-${activeKey}-${previewNonce}`}
            apiBaseUrl={apiBaseUrl}
            selectedId={selectedId}
            fileKey={activeKey}
            autoDownload={autoDownload}
            knownFile={knownFile}
            onSelectId={selectFile}
          />
        </div>
      </main>

      <footer className="footer">
        <span>Connected to server</span>
        <span>CipherVault · 10 MB limit · 10 uploads/min</span>
      </footer>
    </div>
  )
}
