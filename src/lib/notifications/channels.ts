import "server-only";

import type { Prisma } from "@prisma/client";
import type { NotificationType } from "@prisma/client";

/**
 * Delivery is provider-agnostic. A `NotificationChannel` takes a resolved payload and gets it to
 * one user; the reminder dispatcher fans a payload across every registered channel. Add email /
 * FCM / APNs by implementing this interface and adding it to `getNotificationChannels()` — no
 * caller changes.
 */
export interface DeliverablePayload {
  type: NotificationType;
  title: string;
  body?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  data?: Prisma.InputJsonValue;
}

interface DeliveryResult {
  channel: string;
  ok: boolean;
  skipped?: boolean;
  error?: string;
}
