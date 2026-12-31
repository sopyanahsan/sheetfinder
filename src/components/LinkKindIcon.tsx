import { Link2 } from 'lucide-react';
import type { LinkKind } from '../lib/link';

/**
 * Brand marks for auto-detected link sources (drawn inline so there is no network dependency).
 * Each mark is decorative; the surrounding badge carries the accessible label.
 */
export function LinkKindIcon({ kind }: { kind: LinkKind }) {
  switch (kind) {
    case 'gs':
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="#0F9D58"
            d="M14.727 6h6l-6-6zm0 .727H14V0H4.91c-.905 0-1.637.732-1.637 1.636v20.728c0 .904.732 1.636 1.636 1.636h14.182c.904 0 1.636-.732 1.636-1.636V6.727z"
          />
          <path fill="#87CEAC" d="M14.727 6h6l-6-6z" />
          <rect x="7.1" y="9.1" width="9.8" height="8.6" rx="0.4" fill="#fff" />
          <g fill="#0F9D58">
            <rect x="7.9" y="9.9" width="3.75" height="2.15" />
            <rect x="12.35" y="9.9" width="3.75" height="2.15" />
            <rect x="7.9" y="12.65" width="3.75" height="2.15" />
            <rect x="12.35" y="12.65" width="3.75" height="2.15" />
            <rect x="7.9" y="15.4" width="3.75" height="1.6" />
            <rect x="12.35" y="15.4" width="3.75" height="1.6" />
          </g>
        </svg>
      );
    case 'gdrive':
      return (
        <svg viewBox="0 0 87.3 78" width="23" height="21" aria-hidden="true">
          <path fill="#0066DA" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" />
          <path fill="#00AC47" d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z" />
          <path fill="#EA4335" d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" />
          <path fill="#00832D" d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" />
          <path fill="#2684FC" d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" />
          <path fill="#FFBA00" d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" />
        </svg>
      );
    case 'gdoc':
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M14.727 6.727H14V0H4.91c-.905 0-1.637.732-1.637 1.636v20.728c0 .904.732 1.636 1.636 1.636h14.182c.904 0 1.636-.732 1.636-1.636V6.727zm-.545 10.455H7.09v-1.364h7.09v1.364zm2.727-3.273H7.091v-1.364h9.818zm0-3.273H7.091V9.273h9.818zM14.727 6h6l-6-6z"
          />
        </svg>
      );
    case 'gslides':
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="#F4B400"
            d="M14.727 6h6l-6-6zm0 .727H14V0H4.91c-.905 0-1.637.732-1.637 1.636v20.728c0 .904.732 1.636 1.636 1.636h14.182c.904 0 1.636-.732 1.636-1.636V6.727z"
          />
          <path fill="#FADA80" d="M14.727 6h6l-6-6z" />
          <rect x="7.1" y="9.1" width="9.8" height="8.4" rx="1" fill="#fff" />
          <rect x="8.5" y="10.5" width="7" height="5.6" rx="0.6" fill="none" stroke="#F4B400" strokeWidth="1.1" />
        </svg>
      );
    case 'gforms':
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="#7248B9"
            d="M14.727 6h6l-6-6zm0 .727H14V0H4.91c-.905 0-1.637.732-1.637 1.636v20.728c0 .904.732 1.636 1.636 1.636h14.182c.904 0 1.636-.732 1.636-1.636V6.727zM7.91 17.318a.819.819 0 1 1 .001-1.638.819.819 0 0 1 0 1.638zm0-3.273a.819.819 0 1 1 .001-1.637.819.819 0 0 1 0 1.637zm0-3.272a.819.819 0 1 1 .001-1.638.819.819 0 0 1 0 1.638zm9 6.409h-6.818v-1.364h6.818zm0-3.273h-6.818v-1.364h6.818zm0-3.273h-6.818V9.273h6.818z"
          />
        </svg>
      );
    case 'onedrive':
      return (
        <svg viewBox="0 0 256 165" width="24" height="16" aria-hidden="true">
          <path fill="#0364B8" d="m154.66 110.682 52.842-50.534c-10.976-42.8-54.57-68.597-97.37-57.62a80 80 0 0 0-46.952 33.51c.817-.02 91.48 74.644 91.48 74.644" />
          <path fill="#0078D4" d="m97.618 45.552-.002.009a63.7 63.7 0 0 0-33.619-9.543c-.274 0-.544.017-.818.02C27.852 36.476-.432 65.47.005 100.798a63.97 63.97 0 0 0 11.493 35.798l79.165-9.915 60.694-48.94z" />
          <path fill="#1490DF" d="M207.502 60.148a53 53 0 0 0-3.51-.131 51.8 51.8 0 0 0-20.61 4.254l-.002-.005-32.022 13.475 35.302 43.607 63.11 15.341c13.62-25.283 4.164-56.82-21.12-70.44a52 52 0 0 0-21.148-6.1" />
          <path fill="#28A8EA" d="M11.498 136.596a63.91 63.91 0 0 0 52.5 27.417h139.994a51.99 51.99 0 0 0 45.778-27.323l-98.413-58.95z" />
        </svg>
      );
    case 'sharepoint':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="15" cy="8.4" r="5" fill="#1B9BA3" />
          <circle cx="17.3" cy="14" r="4" fill="#0F7C86" />
          <circle cx="11" cy="14.8" r="4.3" fill="#38B6B0" />
          <rect x="2.2" y="7.2" width="10.8" height="11.6" rx="2.2" fill="#036C70" />
          <path
            fill="#fff"
            d="M9.35 11.65c-.5-.35-1.1-.55-1.7-.55-.8 0-1.3.35-1.3.88 0 .47.38.75 1.35.98 1.25.3 1.95.82 1.95 1.82 0 1.12-.98 1.87-2.32 1.87-.9 0-1.68-.26-2.28-.75l.52-1.07c.48.39 1.1.62 1.72.62.76 0 1.2-.33 1.2-.82 0-.47-.35-.73-1.31-.98-1.26-.3-1.96-.83-1.96-1.82 0-1.12.94-1.8 2.26-1.8.84 0 1.54.22 2.07.62z"
          />
        </svg>
      );
    case 'dropbox':
      return (
        <svg viewBox="0 0 256 218" width="22" height="19" aria-hidden="true">
          <path
            fill="#0061FF"
            d="M63.995 0 0 40.771l63.995 40.772L128 40.771zM192 0l-64 40.775 64 40.775 64.001-40.775zM0 122.321l63.995 40.772L128 122.321 63.995 81.55zM192 81.55l-64 40.775 64 40.774 64-40.774zM64 176.771l64.005 40.772L192 176.771 128.005 136z"
          />
        </svg>
      );
    case 'link':
    default:
      return <Link2 size={18} strokeWidth={2.2} color="#6D3FD1" aria-hidden="true" />;
  }
}
