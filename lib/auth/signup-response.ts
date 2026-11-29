// SEC-03: consistent sign-up responses (anti-enumeration).
//
// The sign-up page must not reveal whether an email address is already
// registered. Supabase already obfuscates a duplicate as a success with an
// empty `identities` array, but it can also return a structured error
// (`user_already_exists` / `email_exists`). We collapse ALL of these — a brand
// new account, the empty-identities duplicate, and the already-exists error —
// into one neutral notice, identical to a successful sign-up.
//
// We branch on Supabase's structured `error.code`, not on error text, as
// Supabase recommends (error messages are not a stable API; codes are):
// https://supabase.com/docs/reference/javascript/auth-error-codes
//
// RQA's own actionable validation (missing fields, password too short) runs
// BEFORE sign-up in app/login/actions.ts and is unaffected. Any other sign-up
// error returns an app-written message, never Supabase's raw text.

/** Blue informational banner heading. */
export const SIGNUP_RECEIVED_TITLE = "Signup request received";

/** Blue informational banner body — identical for new and already-registered. */
export const SIGNUP_RECEIVED =
  "If you're creating a new account, check your inbox for a confirmation link. " +
  "If you already have an account, select Sign in.";

/** Structured codes that mean "this address is already registered." */
const ALREADY_REGISTERED_CODES = new Set(["user_already_exists", "email_exists"]);

/** App-written messages for other sign-up errors, keyed by Supabase error code. */
const SIGNUP_ERROR_MESSAGES: Record<string, string> = {
  weak_password: "Choose a stronger password, then try again.",
  over_email_send_rate_limit: "Too many attempts just now. Wait a minute, then try again.",
  over_request_rate_limit: "Too many attempts just now. Wait a minute, then try again.",
  email_address_invalid: "Enter a valid email address, then try again.",
  validation_failed: "Check your email and password, then try again.",
  signup_disabled: "Sign-ups are temporarily unavailable. Please try again later.",
};

const SIGNUP_ERROR_FALLBACK =
  "We couldn't create your account just now. Please try again in a moment.";

export interface SignupResponse {
  error?: string;
  notice?: string;
}

/** The subset of Supabase's AuthError we rely on (code is the stable field). */
export interface SignUpErrorLike {
  code?: string;
  message: string;
}

/**
 * Map a `supabase.auth.signUp()` result to what the sign-up page shows.
 *
 * - Success (including the empty-`identities` duplicate) -> neutral notice.
 * - `user_already_exists` / `email_exists` -> the SAME neutral notice.
 * - Any other error -> an app-written message (never Supabase's raw text).
 */
export function neutralizeSignup(result: { error: SignUpErrorLike | null }): SignupResponse {
  const { error } = result;

  if (!error) {
    // New account, or a duplicate obfuscated as success with no identities.
    return { notice: SIGNUP_RECEIVED };
  }

  if (error.code && ALREADY_REGISTERED_CODES.has(error.code)) {
    // Already registered — identical to the success response, so the page
    // reveals nothing about whether the address exists.
    return { notice: SIGNUP_RECEIVED };
  }

  return { error: (error.code && SIGNUP_ERROR_MESSAGES[error.code]) || SIGNUP_ERROR_FALLBACK };
}
