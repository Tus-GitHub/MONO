import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { ThemeApplier } from "@/components/settings/theme-applier";
import { CoupleSync } from "@/components/system/couple-sync";
import { coupleRevision } from "@/server/services/couple-sync-service";
import { getCoupleContextForRender } from "@/lib/authz";
import { CoupleRequiredError } from "@/lib/errors";
import { requireOnboarded } from "@/lib/onboarding";
import { timed } from "@/lib/perf/timing";
import { getCoupleMembersLite } from "@/server/services/couple-service";
import { getUnreadNotificationCount } from "@/server/services/notification-service";
import { getUserSettings } from "@/server/services/user-settings-service";

export default async function AppLayout({ children }: { children: ReactNode }) {
  // Finished onboarding, or this redirects to the right step. The couple lookup runs at the
  // same time (one round trip instead of two in a row); the onboarding guard still decides first.
  const contextPromise = timed("layout.couple", () => getCoupleContextForRender());
  contextPromise.catch(() => undefined); // handled below; avoids an unhandled rejection on redirect
  const { user } = await timed("layout.onboarding", () => requireOnboarded());
  const context = await contextPromise;
  if (!context) throw new CoupleRequiredError();
  const { couple } = context;
  const [members, settings, unreadCount, revision] = await timed("layout.shell-queries", () => Promise.all([
    getCoupleMembersLite(couple.id),
    getUserSettings(user.id),
    getUnreadNotificationCount(user.id).catch(() => 0),
    coupleRevision(couple.id, couple.updatedAt),
  ]));

  return (
    <CoupleSync revision={revision}>
      <AppShell user={user} couple={couple} members={members} unreadCount={unreadCount}>
        <ThemeApplier theme={settings.theme} />
        {children}
      </AppShell>
    </CoupleSync>
  );
}
