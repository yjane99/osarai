import { useLocation, useNavigate } from 'react-router-dom'

/** Returns to the previous screen, or to the fallback when the app was opened on this page. */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate()
  const { key } = useLocation()
  return () => {
    if (key === 'default') void navigate(fallback, { replace: true })
    else void navigate(-1)
  }
}
