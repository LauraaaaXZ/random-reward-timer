/// <reference types="vite/client" />
declare module '*.css';

interface ImportMetaEnv {
  /** PostHog project API key (phc_...). Unset = analytics off. */
  readonly VITE_POSTHOG_KEY?: string;
  /** e.g. https://eu.i.posthog.com. Defaults to the US cloud. */
  readonly VITE_POSTHOG_HOST?: string;
  /** Overrides the default feedback mailto: link. */
  readonly VITE_FEEDBACK_URL?: string;
}
