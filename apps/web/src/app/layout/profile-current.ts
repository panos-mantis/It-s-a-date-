import { useLocation } from 'react-router';
import { paths } from '../paths';

/** `aria-current` for a link to a Profile tab: path and hash must both match; no hash is `#ideas`. */
export function useProfileCurrent(tab: 'ideas' | 'saved'): 'page' | undefined {
  const { pathname, hash } = useLocation();
  if (pathname !== paths.profile) return undefined;
  return (hash.slice(1) || 'ideas') === tab ? 'page' : undefined;
}
