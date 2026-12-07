/** Same rule as Supabase Auth (config.jsonc / deploy workflow): 8+ characters with a lowercase letter, an uppercase letter and a digit. */
export const PASSWORD_HINT = "At least 8 characters, with an uppercase letter, a lowercase letter and a number.";

/** Returns what's missing, or null if the password is acceptable. */
export function passwordProblem(pw: string): string | null {
  const missing = [pw.length < 8 && "8 characters", !/[a-z]/.test(pw) && "a lowercase letter", !/[A-Z]/.test(pw) && "an uppercase letter", !/\d/.test(pw) && "a number"].filter(Boolean) as string[];
  if (!missing.length) return null;
  return `Your password needs ${missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0]}.`;
}
