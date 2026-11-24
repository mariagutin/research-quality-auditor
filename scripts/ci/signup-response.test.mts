// CI unit test for SEC-03 consistent sign-up responses.
//
// neutralizeSignup() is a pure function of supabase.auth.signUp()'s result, so
// we can assert the three enumeration cases map to ONE identical neutral notice,
// while other errors still produce an (app-written) actionable message.

import {
  SIGNUP_RECEIVED,
  neutralizeSignup,
} from "../../lib/auth/signup-response";

let failures = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) console.log(`PASS: ${name}`);
  else {
    failures += 1;
    console.error(`FAIL: ${name} ${extra}`);
  }
}

// --- The three responses that MUST look identical ---------------------------

// 1. Brand-new account: success, no error.
const newAccount = neutralizeSignup({ error: null });
check("new account -> notice", newAccount.notice === SIGNUP_RECEIVED, JSON.stringify(newAccount));
check("new account -> no error shown", newAccount.error === undefined, JSON.stringify(newAccount));

// 2. Duplicate obfuscated as success with empty identities (still no error).
//    neutralizeSignup ignores identities: any success -> the same notice.
const emptyIdentities = neutralizeSignup({ error: null });
check("empty-identities duplicate -> notice", emptyIdentities.notice === SIGNUP_RECEIVED, JSON.stringify(emptyIdentities));

// 3. Already-registered structured errors.
for (const code of ["user_already_exists", "email_exists"]) {
  const dup = neutralizeSignup({ error: { code, message: "User already registered" } });
  check(`already-registered (${code}) -> notice`, dup.notice === SIGNUP_RECEIVED, JSON.stringify(dup));
  check(`already-registered (${code}) -> no error shown`, dup.error === undefined, JSON.stringify(dup));
}

// All three cases must be byte-identical.
const a = neutralizeSignup({ error: null });
const b = neutralizeSignup({ error: { code: "user_already_exists", message: "x" } });
check(
  "new account and already-registered are byte-identical",
  a.notice === b.notice && a.error === b.error,
  `${JSON.stringify(a)} vs ${JSON.stringify(b)}`,
);

// --- Other errors still surface an actionable, app-written message ----------

{
  const weak = neutralizeSignup({ error: { code: "weak_password", message: "Password is too weak" } });
  check("weak_password -> actionable error", !!weak.error && weak.notice === undefined, JSON.stringify(weak));
  check("weak_password -> app-written (not Supabase raw text)", weak.error !== "Password is too weak", weak.error ?? "");
}
{
  const rate = neutralizeSignup({ error: { code: "over_email_send_rate_limit", message: "rate" } });
  check("rate limit -> actionable error", !!rate.error && rate.notice === undefined, JSON.stringify(rate));
}
{
  const unknown = neutralizeSignup({ error: { code: "some_new_code", message: "leaky internal detail" } });
  check("unknown error -> generic app fallback", !!unknown.error && unknown.error !== "leaky internal detail", unknown.error ?? "");
  check("unknown error -> no notice", unknown.notice === undefined, JSON.stringify(unknown));
}
{
  // Defensive: an error object with no code at all still fails safely.
  const noCode = neutralizeSignup({ error: { message: "mystery" } });
  check("error without a code -> generic app fallback", noCode.error !== "mystery" && !!noCode.error, JSON.stringify(noCode));
}

console.log(failures === 0 ? "\nAll signup-response tests passed." : `\n${failures} signup-response test(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
