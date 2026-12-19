import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import UploadZone from '../../components/UploadZone'

// jsdom's File has no arrayBuffer() — polyfill it so page-count detection can run.
if (!File.prototype.arrayBuffer) {
  File.prototype.arrayBuffer = function () {
    return Promise.resolve(new ArrayBuffer(0))
  }
}

function selectFile(container, file) {
  const input = container.querySelector('input[type="file"]')
  fireEvent.change(input, { target: { files: [file] } })
}

describe('UploadZone', () => {
  it('shows an error for a file over the size limit', async () => {
    const onFileReady = vi.fn()
    const { container } = render(<UploadZone onFileReady={onFileReady} />)
    const tooBig = new File([new Uint8Array(11 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' })

    selectFile(container, tooBig)

    expect(await screen.findByText('errors.file_too_large')).toBeInTheDocument()
  })

  it('clears a previous error once a valid file is selected', async () => {
    const onFileReady = vi.fn()
    const { container } = render(<UploadZone onFileReady={onFileReady} />)
    const tooBig = new File([new Uint8Array(11 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' })
    const ok = new File(['hello'], 'doc.pdf', { type: 'application/pdf' })

    selectFile(container, tooBig)
    expect(await screen.findByText('errors.file_too_large')).toBeInTheDocument()

    selectFile(container, ok)
    await waitFor(() => expect(screen.queryByText('errors.file_too_large')).not.toBeInTheDocument())
    expect(await screen.findByText('doc.pdf')).toBeInTheDocument()
  })

  it('shows the detected page count alongside the file size with a separator', async () => {
    const onFileReady = vi.fn()
    const { container } = render(<UploadZone onFileReady={onFileReady} />)
    const ok = new File(['hello'], 'doc.pdf', { type: 'application/pdf' })

    selectFile(container, ok)

    // pdfjs-dist is mocked globally to resolve numPages: 3 (see src/test/setup.js);
    // the i18next test mock returns the base key (it doesn't resolve _one/_other suffixes).
    await waitFor(() => expect(container.textContent).toContain('upload.pages_detected'))
    const pageCountEl = container.querySelector('.text-green.font-semibold')
    expect(pageCountEl.textContent).toBe(' · upload.pages_detected')
  })
})
