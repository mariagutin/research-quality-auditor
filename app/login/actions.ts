"use server";

// Auth server actions for sign-up, login, and sign-out.
//
// These run on the server using our cookie-based server client, so each call
// acts AS the signed-in user (or anonymously, before login). With email
// confirmation ON, sign-up creates an unconfirmed account and no session until
// the user clicks the emailed link (handled by app/auth/confirm/route.ts).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { neutralizeSignup } from "@/lib/auth/signup-response";

export type AuthState = { error?: string; notice?: string };

export async function authenticate(
  _prevState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const intent = String(formData.get("intent") ?? "login");
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter both your email and password." };
  }

  const supabase = await createClient();

  if (intent === "signup") {
    if (password.length < 6) {
      return { error: "Password must be at least 6 characters." };
    }

    const origin = (await headers()).get("origin") ?? "";
    const result = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${origin}/auth/confirm` },
    });

    // SEC-03: a new account and both already-registered responses return the
    // same neutral notice, so the page never reveals whether an address exists.
    // Other sign-up errors get an app-written message. (Actionable validation —
    // missing fields, password length — is handled above, before sign-up.)
    return neutralizeSignup(result);
  }

  // Default: log in an existing, confirmed account.
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (/confirm/i.test(error.message)) {
      return {
        error:
          "Your email isn't confirmed yet. Check your inbox for the " +
          "confirmation link, then try again.",
      };
    }
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signout(): Promise<void> {
  const supabase = await createClient();
  // scope 'local' ends only this session (not every device).
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/login");
}
