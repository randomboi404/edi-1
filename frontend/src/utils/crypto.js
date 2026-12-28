const IV_LENGTH = 12
const META_LEN_BYTES = 4

function bytesToBase64Url(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function parseKeyFromHash(hash) {
  const raw = (hash || '').replace(/^#/, '')
  if (!raw) return ''
  const params = new URLSearchParams(raw)
  return (params.get('key') || '').trim()
}

export function buildShareUrl(fileId, key) {
  if (!fileId) return ''
  const base = `${window.location.origin}${window.location.pathname}?file=${encodeURIComponent(fileId)}`
  return key ? `${base}#key=${encodeURIComponent(key)}` : base
}

export async function encryptFile(file) {
  if (!window.crypto?.subtle) {
    throw new Error('Web Cryptography API requires a secure (HTTPS) context.')
  }

  const cryptoKey = await window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  )
  const rawKey = new Uint8Array(await window.crypto.subtle.exportKey('raw', cryptoKey))
  const iv = window.crypto.getRandomValues(new Uint8Array(IV_LENGTH))

  const meta = JSON.stringify({
    name: file.name || 'file',
    type: file.type || 'application/octet-stream',
  })
  const metaBytes = new TextEncoder().encode(meta)
  const fileBytes = new Uint8Array(await file.arrayBuffer())

  const plaintext = new Uint8Array(META_LEN_BYTES + metaBytes.length + fileBytes.length)
  new DataView(plaintext.buffer).setUint32(0, metaBytes.length, false)
  plaintext.set(metaBytes, META_LEN_BYTES)
  plaintext.set(fileBytes, META_LEN_BYTES + metaBytes.length)

  const ciphertext = new Uint8Array(
    await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, plaintext),
  )

  const combined = new Uint8Array(IV_LENGTH + ciphertext.length)
  combined.set(iv, 0)
  combined.set(ciphertext, IV_LENGTH)

  const encryptedFile = new File([combined], 'encrypted.bin', {
    type: 'application/octet-stream',
  })

  return {
    encryptedFile,
    key: bytesToBase64Url(rawKey),
  }
}

export async function decryptBlob(blob, keyBase64Url) {
  if (!window.crypto?.subtle) {
    throw new Error('Web Cryptography API requires a secure (HTTPS) context.')
  }

  const rawKey = base64UrlToBytes(keyBase64Url)
  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  )

  const combined = new Uint8Array(await blob.arrayBuffer())
  if (combined.length <= IV_LENGTH) {
    throw new Error('Encrypted payload is invalid or corrupted.')
  }

  const iv = combined.slice(0, IV_LENGTH)
  const ciphertext = combined.slice(IV_LENGTH)

  let plaintextBuffer
  try {
    plaintextBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      ciphertext,
    )
  } catch {
    throw new Error('Unable to decrypt file. Verify the full share link including #key=...')
  }

  const plaintext = new Uint8Array(plaintextBuffer)
  if (plaintext.length < META_LEN_BYTES) {
    throw new Error('Decrypted payload is malformed.')
  }

  const metaLen = new DataView(plaintext.buffer, plaintext.byteOffset, plaintext.byteLength).getUint32(0, false)
  const metaBytes = plaintext.slice(META_LEN_BYTES, META_LEN_BYTES + metaLen)
  const fileBytes = plaintext.slice(META_LEN_BYTES + metaLen)

  let meta = { name: '', type: 'application/octet-stream' }
  try {
    meta = JSON.parse(new TextDecoder().decode(metaBytes))
  } catch {
    // Fall back to defaults if metadata fails to parse.
  }

  const contentType = meta.type || 'application/octet-stream'
  return {
    blob: new Blob([fileBytes], { type: contentType }),
    name: meta.name || '',
    contentType,
    size: fileBytes.byteLength,
  }
}
