"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cookies } from "next/headers";
import { sessionCookieOptions } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { pushEndpointSchema, pushSubscriptionSchema } from "@/lib/notifications/subscription";

import { requireUser } from "@/lib/auth/current-user";
import { authorizeDate } from "@/lib/authz";
import { NOTIFICATION_CATEGORIES } from "@/lib/notifications/prefs";
import { errorState, successState, type ActionState } from "@/lib/utils/result";
import { zonedTimeToUtc } from "@/lib/utils/timezone";
import { idSchema } from "@/lib/validation/common";
import {
  setPushSubscription,
  updateNotificationPrefs,
} from "@/server/services/notification-preference-service";
import { clearCustomReminder, setCustomReminder } from "@/server/services/reminder-service";
import { toActionError } from "@/server/actions/_helpers";
import { requireAuthSession } from "@/server/services/session-service";

const bool = (value: FormDataEntryValue | null) => value === "on" || value === "true";

const prefKeys = NOTIFICATION_CATEGORIES;

export async function updateNotificationPrefsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const patch = Object.fromEntries(
    prefKeys.map((key) => [key, bool(formData.get(key))]),
  ) as Record<(typeof prefKeys)[number], boolean>;

  try {
    await updateNotificationPrefs(user.id, patch);
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/settings/notifications");
  return successState(undefined, "Preferences saved.");
}

const subscriptionSchema = pushSubscriptionSchema.nullable();

export async function savePushSubscriptionAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const raw = formData.get("subscription");
  let parsed: z.infer<typeof subscriptionSchema>;
  try {
    parsed = subscriptionSchema.parse(raw === "null" || raw == null ? null : JSON.parse(String(raw)));
  } catch {
    return errorState("That subscription looks malformed.");
  }
  try {
    const cookieStore = await cookies();
    if (parsed) {
      const session = await requireAuthSession();
      const device = await setPushSubscription(user.id, parsed, undefined, session.sessionId);
      cookieStore.set("mono_push_device", device!.id, sessionCookieOptions(365 * 86_400));
    } else {
      const endpoint = pushEndpointSchema.safeParse(formData.get("endpoint"));
      if (endpoint.success) await setPushSubscription(user.id, null, endpoint.data);
      else {
        const deviceId = cookieStore.get("mono_push_device")?.value;
        if (deviceId) await prisma.pushSubscription.deleteMany({ where: { id: deviceId, userId: user.id } });
      }
      cookieStore.delete("mono_push_device");
    }
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/settings/notifications");
  return successState(undefined, parsed ? "Browser notifications on." : "Browser notifications off.");
}

// `at` is the raw <input type="datetime-local"> value: "YYYY-MM-DDTHH:mm" (no offset).
const customReminderSchema = z.object({
  dateId: idSchema,
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a date and time."),
});

export async function setCustomReminderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = customReminderSchema.safeParse({
    dateId: formData.get("dateId"),
    at: formData.get("at"),
  });
  if (!parsed.success) {
    return errorState(parsed.error.issues[0]?.message ?? "Check the reminder time.");
  }
  try {
    // couple-scope the date, then read its timezone so the wall-clock time means what the user meant
    const { context, resource } = await authorizeDate(parsed.data.dateId);
    const [ymd, hm] = parsed.data.at.split("T");
    const [hh, mm] = hm.split(":").map(Number);
    const at = zonedTimeToUtc(ymd, hh, mm, context.couple.timezone);
    if (at.getTime() <= Date.now()) return errorState("Pick a time in the future.");
    await setCustomReminder(resource.id, user.id, at);
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath(`/dates/${parsed.data.dateId}`);
  return successState(undefined, "Reminder set.");
}

export async function clearCustomReminderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const dateId = idSchema.parse(formData.get("dateId"));
  try {
    const { resource } = await authorizeDate(dateId);
    await clearCustomReminder(resource.id, user.id);
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath(`/dates/${dateId}`);
  return successState(undefined, "Reminder cleared.");
}
