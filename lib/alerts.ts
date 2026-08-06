export const ALERT_EVENT_TYPES = [
  "created",
  "sent",
  "received",
  "acknowledged",
  "action_taken",
  "outcome_recorded",
] as const;
export type AlertEventType = (typeof ALERT_EVENT_TYPES)[number];

/**
 * The only event types the current UI can record (app/alerts/actions.ts,
 * point 4 of the Section D spec). 'sent'/'received' exist in the DB
 * vocabulary and the honesty constraint (point 3) forbids auto-recording
 * them -- but nothing in this session's UI records them either, since no
 * recipient/dispatch UI was in scope. That's Section L's entry point.
 */
export const HUMAN_RECORDABLE_EVENT_TYPES = ["acknowledged", "action_taken", "outcome_recorded"] as const;
export type HumanRecordableEventType = (typeof HUMAN_RECORDABLE_EVENT_TYPES)[number];

export const ALERT_RECIPIENT_CHANNELS = ["dashboard", "sms", "email", "whatsapp", "other"] as const;
export type AlertRecipientChannel = (typeof ALERT_RECIPIENT_CHANNELS)[number];

export const ALERT_DELIVERY_STATUSES = ["pending", "sent", "delivered", "failed"] as const;
export type AlertDeliveryStatus = (typeof ALERT_DELIVERY_STATUSES)[number];
