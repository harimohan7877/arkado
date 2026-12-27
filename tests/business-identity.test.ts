import { expect, it } from "vitest";
import { normalizeIdentity, PUBLIC_EMAIL, PUBLIC_ADDRESS, ABOUT_STORY } from "../lib/business-identity";
import { DEFAULT_SETTINGS } from "../lib/default-settings";

it("normalizes legacy location and email on read without changing jurisdiction", () => {
  const settings = {
    contact: { address: "Ward No 14, Sardarshahar, Churu, Rajasthan - 331403", email: "support@arkado.in" },
    social: { gmail_url: "mailto:support@arkado.in" },
    gmail_support_email: "support@arkado.in",
    about: { founder_location: "Sardarshahar (Churu, Rajasthan)", experience_years: "5+ years" },
    legal: { terms: "Sardarshahar" },
  };
  normalizeIdentity(settings);
  expect(settings.contact).toEqual({ address: PUBLIC_ADDRESS, email: PUBLIC_EMAIL });
  expect(settings.social.gmail_url).toBe("mailto:" + PUBLIC_EMAIL);
  expect(settings.gmail_support_email).toBe(PUBLIC_EMAIL);
  expect(settings.about).toEqual({ founder_location: PUBLIC_ADDRESS });
  expect(settings.legal.terms).toBe("Sardarshahar");
  expect(DEFAULT_SETTINGS.contact.address).toEqual(PUBLIC_ADDRESS);
});

it("leaves custom settings intact", () => {
  const settings = { about: { story: ABOUT_STORY, founder_location: "Other place" }, contact: { address: "Other place" }, social: { gmail_url: "mailto:help@example.org" } };
  const before = structuredClone(settings);
  normalizeIdentity(settings);
  expect(settings).toEqual(before);
});
