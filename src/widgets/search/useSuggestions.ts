import { useEffect, useRef, useState } from 'react';
import { useLayoutStore } from '../../store/layoutStore';
import {
  SUGGESTION_LIMIT,
  SUGGESTION_SOURCES,
  SUGGESTION_TIMEOUT_MS,
  parseSearchPrefix,
  parseSuggestionPayload,
  suggestionProviders,
  type SuggestionSourceId,
} from '../../utils/searchEngine';

/** SE-04: only the newest request id may publish results. */
export interface SuggestionGate {
  next: () => number;
  isCurrent: (id: number) => boolean;
}

export function createSuggestionGate(): SuggestionGate {
  let latest = 0;
  return {
    next: () => {
      latest += 1;
      return latest;
    },
    isCurrent: (id) => id === latest,
  };
}

async function requestSuggestions(
  source: SuggestionSourceId,
  query: string,
  signal: AbortSignal,
): Promise<string[]> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timeout = window.setTimeout(() => controller.abort(), SUGGESTION_TIMEOUT_MS);

  try {
    const response = await fetch(SUGGESTION_SOURCES[source].buildUrl(query), {
      signal: controller.signal,
      credentials: 'omit',
    });
    if (!response.ok) throw new Error(`联想请求失败 (${response.status})`);
    return parseSuggestionPayload(source, await response.text());
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

/** DESIGN §10.5: 150 ms debounce, provider fallback chain, 1500 ms single-request timeout. */
export function useSuggestions(query: string, enabled: boolean): string[] {
  const defaultEngine = useLayoutStore((state) => state.general.searchEngine);
  const customSearchEngines = useLayoutStore((state) => state.general.customSearchEngines);
  const [result, setResult] = useState<{ key: string; items: string[] }>({
    key: '',
    items: [],
  });
  const gateRef = useRef<SuggestionGate>(createSuggestionGate());

  const prefixMatch = parseSearchPrefix(query, customSearchEngines);
  const effectiveEngine = prefixMatch ? (prefixMatch.isCustom ? 'custom' : prefixMatch.engine) : defaultEngine;
  const trimmed = prefixMatch ? prefixMatch.query : query.trim();
  const providers = suggestionProviders[effectiveEngine];
  const active = enabled && trimmed.length > 0 && providers.length > 0;
  const cacheKey = `${effectiveEngine}:${trimmed}`;

  useEffect(() => {
    if (!active) return;

    const gate = gateRef.current;
    const requestId = gate.next();
    const controller = new AbortController();

    const run = async () => {
      for (const source of providers) {
        try {
          const list = await requestSuggestions(source, trimmed, controller.signal);
          if (controller.signal.aborted || !gate.isCurrent(requestId)) return;
          setResult({ key: cacheKey, items: list.slice(0, SUGGESTION_LIMIT) });
          return;
        } catch {
          if (controller.signal.aborted || !gate.isCurrent(requestId)) return;
        }
      }
      if (gate.isCurrent(requestId)) setResult({ key: cacheKey, items: [] });
    };

    const timer = window.setTimeout(() => {
      void run();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [active, cacheKey, trimmed, providers]);

  return active && result.key === cacheKey ? result.items : [];
}
