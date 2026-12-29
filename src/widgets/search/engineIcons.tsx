import { Globe } from 'lucide-react';
import type { SearchEngineId } from '../../utils/searchEngine';

interface EngineIconProps {
  size: number;
}

function GoogleMark({ size }: EngineIconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.59-5.17 3.59-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.29a12 12 0 0 0 0 10.74l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

function BingMark({ size }: EngineIconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#0F8F80" />
      <path
        fill="#fff"
        d="M9.6 5.2h2.35v5.05c.5-.5 1.2-.8 2.05-.8 1.95 0 3.4 1.55 3.4 3.65s-1.45 3.65-3.4 3.65c-.9 0-1.7-.3-2.2-.85v.7H9.6V5.2Zm3.9 9.05c.95 0 1.6-.7 1.6-1.8s-.65-1.8-1.6-1.8-1.6.75-1.6 1.8.65 1.8 1.6 1.8Z"
      />
    </svg>
  );
}

function BaiduMark({ size }: EngineIconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#2932E1" />
      <ellipse cx="8.3" cy="9.1" rx="1.7" ry="2.2" fill="#fff" />
      <ellipse cx="11.9" cy="7.6" rx="1.7" ry="2.2" fill="#fff" />
      <ellipse cx="15.5" cy="9.1" rx="1.7" ry="2.2" fill="#fff" />
      <path
        fill="#fff"
        d="M12 12.2c2.6 0 4.7 2 4.7 4.4 0 1.8-1.4 2.9-3.1 2.9-.6 0-1.1-.2-1.6-.2s-1 .2-1.6.2c-1.7 0-3.1-1.1-3.1-2.9 0-2.4 2.1-4.4 4.7-4.4Z"
      />
    </svg>
  );
}

function DuckDuckGoMark({ size }: EngineIconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#DE5833" />
      <path
        fill="#fff"
        d="M11.1 5.9a4.9 4.9 0 0 1 4.9 4.9v4.7l-1.9 1.6-6.6-1.1V10.8a4.9 4.9 0 0 1 3.6-4.9Z"
      />
      <path fill="#FDD20A" d="M15.7 11.2h4l-2 2.1h-2z" />
      <circle cx="12.9" cy="10.1" r="0.8" fill="#2A2A2A" />
    </svg>
  );
}

/** Inline brand marks (DESIGN §10.5); custom engines fall back to a globe. */
export function SearchEngineIcon({ engine, size }: { engine: SearchEngineId; size: number }) {
  switch (engine) {
    case 'google':
      return <GoogleMark size={size} />;
    case 'bing':
      return <BingMark size={size} />;
    case 'baidu':
      return <BaiduMark size={size} />;
    case 'duckduckgo':
      return <DuckDuckGoMark size={size} />;
    default:
      return (
        <Globe size={size} className="text-zinc-600 dark:text-zinc-200" strokeWidth={1.8} />
      );
  }
}
