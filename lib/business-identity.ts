export const PUBLIC_ADDRESS = "Dhadhriya Banirotan, Churu, Rajasthan - 331001";
export const PUBLIC_EMAIL = "hello@arkado.store";
export const ABOUT_STORY = "Arkado is an independent exam preparation platform. We create our own study kits for national and state exams, from SSC and banking to state CETs.";

// Only retire known legacy defaults. Leave custom admin values and legal text intact.
export function publicEmail(value?: string) {
  const email = value?.trim();
  return !email || /^support@arkado\.in$/i.test(email) ? PUBLIC_EMAIL : email;
}

type Identity = {
  contact?: { email?: string; address?: string };
  social?: { gmail_url?: string };
  about?: { founder_location?: string; experience_years?: string; story?: string };
  gmail_support_email?: string;
};

export function normalizeIdentity(settings: Identity) {
  const { contact, social, about } = settings;
  const oldLocation = /^(?:Ward No\.? 14,\s*)?Sardarshahar(?:\s*\(Churu, Rajasthan\)|, Churu, Rajasthan - 331403)?$/i;
  if (settings.gmail_support_email) settings.gmail_support_email = publicEmail(settings.gmail_support_email);
  if (contact) {
    if (contact.email) contact.email = publicEmail(contact.email);
    if (!contact.address?.trim() || oldLocation.test(contact.address.trim())) contact.address = PUBLIC_ADDRESS;
  }
  if (social && /^mailto:support@arkado\.in(?:\?|$)/i.test(social.gmail_url?.trim() || "")) {
    social.gmail_url = "mailto:" + PUBLIC_EMAIL;
  }
  if (about) {
    if (!about.founder_location?.trim() || oldLocation.test(about.founder_location.trim())) about.founder_location = PUBLIC_ADDRESS;
    delete about.experience_years;
    if (about.story?.startsWith("Arkado is a premium study-material marketplace for All-India competitive exams (CET, Patwari, Police, REET, SSC, UPSC, Banking). We deliver deep-level analysis notes")) about.story = ABOUT_STORY;
  }
}
