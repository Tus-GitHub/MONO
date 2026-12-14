import "server-only";

import { AuthProvider } from "@prisma/client";

import { env, googleOAuthConfigured } from "@/config/env";
import { serializable } from "@/lib/db/serializable";
import { AuthenticationError } from "@/lib/errors";
import { assertEmailCanRegister } from "@/lib/auth/registration-policy";
import { reportWarn } from "@/lib/logging/app-log";

/**
 * Google sign-in — architecture seam.
 *
 * The `Account` table, this provider config, and `upsertUserFromOAuthProfile` are all in
 * place so Google (or any OIDC provider) can be switched on by adding credentials and a
 * callback route — no schema or session change required. Nothing here runs until
 * `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are set.
 */
export const googleProvider = {
  id: "google",
  authProvider: AuthProvider.GOOGLE,
  get configured() {
    return googleOAuthConfigured;
  },
  clientId: env.GOOGLE_CLIENT_ID,
  clientSecret: env.GOOGLE_CLIENT_SECRET,
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
  userInfoEndpoint: "https://openidconnect.googleapis.com/v1/userinfo",
  scopes: ["openid", "email", "profile"] as const,
  callbackPath: "/api/auth/google/callback",
} as const;

export function googleRedirectUri(): string {
  return new URL(googleProvider.callbackPath, env.APP_URL).toString();
}

interface OAuthProfile {
  provider: AuthProvider;
  providerAccountId: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  tokens?: {
    accessToken?: string;
    refreshToken?: string;
    idToken?: string;
    tokenType?: string;
    scope?: string;
    expiresAt?: number;
  };
}

/**
 * Idempotently resolve a local user for an external identity. An existing `Account` wins;
 * otherwise we link to a user with the same (verified) email, creating one if needed.
 */
export async function upsertUserFromOAuthProfile(profile: OAuthProfile) {
  const email = profile.email.trim().toLowerCase();

  return serializable(async (tx) => {
    const identity = await assertEmailCanRegister(tx, email);
    const linked = await tx.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
        },
      },
      include: { user: true },
    });
    if (linked) {
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${linked.userId} FOR UPDATE`;
      const current = await tx.user.findUniqueOrThrow({ where: { id: linked.userId } });
      if (current.deletedAt || current.blockedAt) throw new AuthenticationError("This account is unavailable.");
      return current;
    }

    let user = await tx.user.findUnique({ where: { email } });
    if (!user) {
      const name = (profile.name?.trim() || email).slice(0, 80);
      user = await tx.user.create({
        data: {
          ...identity,
          name,
          avatarUrl: profile.avatarUrl ?? null,
          emailVerified: new Date(),
        },
      });
    }

    await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${user.id} FOR UPDATE`;
    let current = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
    if (current.deletedAt || current.blockedAt) throw new AuthenticationError("This account is unavailable.");
    if (!current.emailVerified) {
      // Pre-registration takeover guard: nobody proved they own this mailbox, so whoever created
      // the password account may be an impostor. Google has verified the email, so the real owner
      // now claims the account; every credential and session the impostor holds is destroyed.
      current = await tx.user.update({
        where: { id: current.id },
        data: { emailVerified: new Date(), passwordHash: null, tokenVersion: { increment: 1 } },
      });
      await tx.authSession.updateMany({ where: { userId: current.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.passwordResetToken.deleteMany({ where: { userId: current.id } });
      await tx.pushSubscription.deleteMany({ where: { userId: current.id } });
      reportWarn("auth", "unverified password account claimed through Google; its password, sessions and reset tokens were revoked");
    }
    await tx.account.create({
      data: {
        userId: user.id,
        provider: profile.provider,
        providerAccountId: profile.providerAccountId,
        accessToken: profile.tokens?.accessToken ?? null,
        refreshToken: profile.tokens?.refreshToken ?? null,
        idToken: profile.tokens?.idToken ?? null,
        tokenType: profile.tokens?.tokenType ?? null,
        scope: profile.tokens?.scope ?? null,
        expiresAt: profile.tokens?.expiresAt ?? null,
      },
    });

    return current;
  });
}
