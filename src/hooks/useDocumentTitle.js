import { useEffect } from 'react'

export const DEFAULT_TITLE = 'InkNeighbour — Print it. Drop it. Done.'

/**
 * Sets document.title while mounted, restoring the default site title on unmount
 * so navigating away (or passing a falsy title) never leaves a stale tab title.
 */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} — InkNeighbour` : DEFAULT_TITLE
    return () => { document.title = DEFAULT_TITLE }
  }, [title])
}
