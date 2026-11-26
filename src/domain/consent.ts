/**
 * DPDP Act 2023 consent. Two separate purposes, both opt-in (never pre-ticked).
 * Service updates cover job status, estimates, invoices and service-due reminders for the
 * customer's own vehicle. Marketing covers offers and promotions.
 */
export const CONSENT_PURPOSES = ["service_updates", "marketing"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export const CONSENT_NOTICE_VERSION = "2026-11-v1";

export const CONSENT_TEXT: Record<ConsentPurpose, string> = {
  service_updates:
    "Send me WhatsApp/SMS updates about my vehicle: job status, estimates, invoices and service-due reminders.",
  marketing: "Send me offers and promotions from this garage.",
};

export const CONSENT_CHANNELS = ["qr_page", "counter", "staff_app", "status_page"] as const;
export type ConsentChannel = (typeof CONSENT_CHANNELS)[number];

export interface ConsentState {
  service_updates: boolean;
  marketing: boolean;
}

export interface ConsentEvent {
  purpose: ConsentPurpose;
  granted: boolean;
  at: number;
}

/** Current consent from an event log: the latest event per purpose wins; no event means no consent. */
export function currentConsent(events: ConsentEvent[]): ConsentState {
  const state: ConsentState = { service_updates: false, marketing: false };
  const latest: Partial<Record<ConsentPurpose, number>> = {};
  for (const e of events) {
    if (latest[e.purpose] === undefined || e.at >= (latest[e.purpose] as number)) {
      latest[e.purpose] = e.at;
      state[e.purpose] = e.granted;
    }
  }
  return state;
}

export type MessageCategory = "service" | "marketing";

/** Whether a message of a category may be sent. Service messages need service consent; marketing needs marketing. */
export function maySend(category: MessageCategory, consent: ConsentState): boolean {
  return category === "service" ? consent.service_updates : consent.marketing;
}
