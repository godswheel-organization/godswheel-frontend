// Where listeners reach the GodsWheel team about anything that isn't a sermon report (Settings → Report an issue,
// About → Contact us, the Privacy notice and Terms). A sermon is reported from its own page instead.
export const SUPPORT_EMAIL = "support@godswheel.com";

// A mailto: link with the subject filled in, so the team can tell where a message came from.
export const supportMailto = (subject: string) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
