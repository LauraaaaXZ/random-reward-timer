// Four anonymous events, sent straight to PostHog's capture API with fetch.
// No SDK on purpose: posthog-js would add autocapture, session replay and
// page URLs, which could leak task text. Here every property is whitelisted.
//
// Enabled only when VITE_POSTHOG_KEY is set at build time. Otherwise: no-op,
// no network request, no console output.
import {
  END_STATUSES,
  isBuiltinCategory,
  MODES,
  RETREAT_REASON_IDS,
  type BuiltinCategory,
  type EndStatus,
  type Mode,
  type RetreatReason,
} from './store/storage';

export type EventName = 'page_open' | 'session_start' | 'milestone_5m_passed' | 'session_end_status';
/** `misclick` (< 60 s) and `discarded` (dropped in the > 3 h confirm) close a started session that never got a status. */
export type EndStatusEvent = EndStatus | 'misclick' | 'discarded';

export interface EventInput {
  sessionId?: string;
  mode?: Mode;
  /** Raw category id. Custom ids are reported as `custom`; labels are never accepted. */
  category?: string;
  endStatus?: EndStatusEvent;
  retreatReason?: RetreatReason;
  lang?: string;
}

export interface Payload {
  api_key: string;
  event: EventName;
  distinct_id: string;
  timestamp: string;
  properties: {
    $process_person_profile: false;
    session_id?: string;
    mode?: Mode;
    category?: BuiltinCategory | 'custom';
    end_status?: EndStatusEvent;
    retreat_reason?: RetreatReason;
    lang?: 'zh' | 'en';
  };
}

export type Transport = (url: string, body: string, beacon: boolean) => void;

const END_EVENT_STATUSES: EndStatusEvent[] = [...END_STATUSES, 'misclick', 'discarded'];
const UUIDISH = /^[0-9a-f-]{8,64}$/i;

export function sanitizeCategory(id: string | undefined): BuiltinCategory | 'custom' | undefined {
  if (id === undefined) return undefined;
  if (id === 'read') return 'study'; // legacy id
  return isBuiltinCategory(id) ? id : 'custom';
}

/** Build the exact JSON that leaves the device. Only enum values and random ids survive. */
export function buildPayload(apiKey: string, anonId: string, event: EventName, input: EventInput = {}, now = Date.now()): Payload {
  const properties: Payload['properties'] = { $process_person_profile: false };
  if (input.sessionId && UUIDISH.test(input.sessionId)) properties.session_id = input.sessionId;
  if (input.mode && MODES.includes(input.mode)) properties.mode = input.mode;
  const category = sanitizeCategory(input.category);
  if (category) properties.category = category;
  if (input.endStatus && END_EVENT_STATUSES.includes(input.endStatus)) properties.end_status = input.endStatus;
  if (input.retreatReason && RETREAT_REASON_IDS.includes(input.retreatReason)) properties.retreat_reason = input.retreatReason;
  if (input.lang === 'zh' || input.lang === 'en') properties.lang = input.lang;
  return {
    api_key: apiKey,
    event,
    distinct_id: UUIDISH.test(anonId) ? anonId : 'invalid',
    timestamp: new Date(now).toISOString(),
    properties,
  };
}

export const defaultTransport: Transport = (url, body, beacon) => {
  try {
    if (beacon && typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: 'text/plain' }));
      return;
    }
    void fetch(url, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  } catch {
    // Analytics must never break the app.
  }
};

export interface AnalyticsConfig {
  key?: string;
  host?: string;
  getAnonId: () => string;
  transport?: Transport;
  /** Honour the browser's Do Not Track switch. */
  doNotTrack?: boolean;
}

export interface Analytics {
  enabled: boolean;
  track: (event: EventName, input?: EventInput, opts?: { beacon?: boolean }) => void;
}

export function createAnalytics(config: AnalyticsConfig): Analytics {
  const key = config.key?.trim();
  if (!key || config.doNotTrack) return { enabled: false, track: () => {} };
  const host = (config.host?.trim() || 'https://us.i.posthog.com').replace(/\/+$/, '');
  const url = `${host}/i/v0/e/`;
  const send = config.transport ?? defaultTransport;
  return {
    enabled: true,
    track(event, input, opts) {
      try {
        send(url, JSON.stringify(buildPayload(key, config.getAnonId(), event, input)), opts?.beacon ?? false);
      } catch {
        /* never throw */
      }
    },
  };
}

function browserDoNotTrack(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.doNotTrack === '1';
}

/** App-wide instance. anonId is read lazily so it always matches local storage. */
export function createAppAnalytics(getAnonId: () => string): Analytics {
  return createAnalytics({
    key: import.meta.env.VITE_POSTHOG_KEY as string | undefined,
    host: import.meta.env.VITE_POSTHOG_HOST as string | undefined,
    getAnonId,
    doNotTrack: browserDoNotTrack(),
  });
}
