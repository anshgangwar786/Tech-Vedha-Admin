// KEEP IN SYNC: this file is identical in Tech-Vedha-frontend/lib/phone.ts and Tech-Vedha-Admin/utils/phone.ts,
// so the website forms and the admin (which re-checks every enquiry, and the dashboard's Add / Edit lead) agree.
//
// Phone numbers for visitors in India and abroad. The forms show a country-code drop-down (PHONE_COUNTRIES) next to
// the number box; each country has its own length and leading-digit rule. "Other" takes any international number
// typed with its country code (E.164: 8 to 15 digits). A number typed with "+<code>" always follows that code, so an
// autofilled "+44 7911 123456" works whatever the drop-down shows. Pure functions, no imports: safe on client and server.

export interface PhoneCountry {
  /** ISO 3166 code, sent in the form as `phoneCountry`. */
  iso: string;
  name: string;
  /** Country calling code, digits only ("91"). */
  dial: string;
  /** Digits in the national number (without the country code or a leading 0). */
  min: number;
  max: number;
  /** The whole national number. */
  pattern: RegExp;
  /** Shown as the number box's example text. */
  example: string;
}

/** The drop-down value for "any other country" (the visitor types the country code). */
export const OTHER_PHONE_COUNTRY = "OTHER";
export const DEFAULT_PHONE_COUNTRY = "IN";

/** India first (most visitors), then A–Z. Rules accept mobiles and landlines unless the country's mobiles differ in length. */
export const PHONE_COUNTRIES: readonly PhoneCountry[] = [
  { iso: "IN", name: "India", dial: "91", min: 10, max: 10, pattern: /^[5-9]\d{9}$/, example: "98765 43210" },
  { iso: "AU", name: "Australia", dial: "61", min: 9, max: 9, pattern: /^[2-478]\d{8}$/, example: "412 345 678" },
  { iso: "BH", name: "Bahrain", dial: "973", min: 8, max: 8, pattern: /^[136-9]\d{7}$/, example: "3600 1234" },
  { iso: "BD", name: "Bangladesh", dial: "880", min: 7, max: 10, pattern: /^(?:1[3-9]\d{8}|[2-9]\d{6,9})$/, example: "1812 345678" },
  { iso: "CA", name: "Canada", dial: "1", min: 10, max: 10, pattern: /^[2-9]\d{2}[2-9]\d{6}$/, example: "416 555 0123" },
  { iso: "FR", name: "France", dial: "33", min: 9, max: 9, pattern: /^[1-9]\d{8}$/, example: "6 12 34 56 78" },
  { iso: "DE", name: "Germany", dial: "49", min: 7, max: 12, pattern: /^[1-9]\d{6,11}$/, example: "1512 3456789" },
  { iso: "HK", name: "Hong Kong", dial: "852", min: 8, max: 8, pattern: /^[2-9]\d{7}$/, example: "5123 4567" },
  { iso: "IE", name: "Ireland", dial: "353", min: 7, max: 9, pattern: /^[1-9]\d{6,8}$/, example: "85 012 3456" },
  { iso: "JP", name: "Japan", dial: "81", min: 9, max: 10, pattern: /^[1-9]\d{8,9}$/, example: "90 1234 5678" },
  { iso: "KE", name: "Kenya", dial: "254", min: 9, max: 9, pattern: /^[17]\d{8}$/, example: "712 345678" },
  { iso: "KW", name: "Kuwait", dial: "965", min: 8, max: 8, pattern: /^[124569]\d{7}$/, example: "500 12345" },
  { iso: "MY", name: "Malaysia", dial: "60", min: 8, max: 10, pattern: /^[1-9]\d{7,9}$/, example: "12 345 6789" },
  { iso: "NP", name: "Nepal", dial: "977", min: 7, max: 10, pattern: /^(?:9[678]\d{8}|[1-8]\d{6,7})$/, example: "984 1234567" },
  { iso: "NL", name: "Netherlands", dial: "31", min: 9, max: 9, pattern: /^[1-9]\d{8}$/, example: "6 12345678" },
  { iso: "NZ", name: "New Zealand", dial: "64", min: 8, max: 10, pattern: /^[2-9]\d{7,9}$/, example: "21 123 4567" },
  { iso: "OM", name: "Oman", dial: "968", min: 8, max: 8, pattern: /^[279]\d{7}$/, example: "9212 3456" },
  { iso: "QA", name: "Qatar", dial: "974", min: 8, max: 8, pattern: /^[3-7]\d{7}$/, example: "3312 3456" },
  { iso: "SA", name: "Saudi Arabia", dial: "966", min: 9, max: 9, pattern: /^[15]\d{8}$/, example: "50 123 4567" },
  { iso: "SG", name: "Singapore", dial: "65", min: 8, max: 8, pattern: /^[3689]\d{7}$/, example: "8123 4567" },
  { iso: "ZA", name: "South Africa", dial: "27", min: 9, max: 9, pattern: /^[1-8]\d{8}$/, example: "71 123 4567" },
  { iso: "LK", name: "Sri Lanka", dial: "94", min: 9, max: 9, pattern: /^[1-9]\d{8}$/, example: "71 234 5678" },
  { iso: "AE", name: "United Arab Emirates", dial: "971", min: 8, max: 9, pattern: /^(?:5\d{8}|[2-46-9]\d{7})$/, example: "50 123 4567" },
  { iso: "GB", name: "United Kingdom", dial: "44", min: 9, max: 10, pattern: /^(?:7\d{9}|[1-35689]\d{8,9})$/, example: "7911 123456" },
  { iso: "US", name: "United States", dial: "1", min: 10, max: 10, pattern: /^[2-9]\d{2}[2-9]\d{6}$/, example: "415 555 2671" },
];

/** Example for "Other": the visitor types the country code too. */
export const OTHER_PHONE_EXAMPLE = "+49 1512 3456789";

export const findPhoneCountry = (iso: string | null | undefined): PhoneCountry | undefined =>
  PHONE_COUNTRIES.find((country) => country.iso === String(iso ?? "").toUpperCase());

/** The listed country whose code starts these international digits (longest code wins; +1 → United States). */
export function countryFromDigits(digits: string): PhoneCountry | undefined {
  let best: PhoneCountry | undefined;
  for (const country of PHONE_COUNTRIES) {
    if (!digits.startsWith(country.dial)) continue;
    const longer = !best || country.dial.length > best.dial.length;
    const usOverCanada = best?.dial === country.dial && country.iso === "US";
    if (longer || usOverCanada) best = country;
  }
  return best;
}

/** Leaves only what a phone number can contain while typing: digits, and "+", spaces, "-" for "+44 7911-123456". */
export const cleanPhoneInput = (value: string) => value.replace(/[^\d+\s-]/g, "").slice(0, 20);

/** Why a number was turned down (null when it's fine). */
export type PhoneProblem = "required" | "characters" | "length" | "start" | "international";

export interface PhoneCheck {
  problem: PhoneProblem | null;
  /** The country the number was checked against; undefined for "Other". */
  country?: PhoneCountry;
  /** Country code + national number, digits only ("447911123456"), when valid. */
  e164?: string;
}

/**
 * Checks a number against the chosen country (`countryIso`, from the drop-down).
 * - Typed with "+<code>" or "00<code>": the typed code wins over the drop-down.
 * - No country given (older forms, the admin dashboard): no "+" means India, as before.
 * - "Other", or a "+" code that isn't listed: any 8 to 15 digit international number.
 */
export function checkPhone(input: string, countryIso?: string | null): PhoneCheck {
  const value = String(input ?? "").trim();
  if (!value) return { problem: "required" };
  const compact = value.replace(/[\s\-().]/g, "");
  if (!/^(?:\+|00)?\d+$/.test(compact)) return { problem: "characters" };

  const international = compact.startsWith("+") || compact.startsWith("00");
  let digits = compact.replace(/^(?:\+|00)/, "");
  const chosen = (countryIso || "").toUpperCase();

  let country: PhoneCountry | undefined;
  if (international) {
    // Keep the chosen country when its code matches (+1 is both Canada and the United States).
    const picked = findPhoneCountry(chosen);
    country = picked && digits.startsWith(picked.dial) ? picked : countryFromDigits(digits);
    if (country) digits = digits.slice(country.dial.length);
  } else if (chosen === OTHER_PHONE_COUNTRY) {
    country = undefined;
  } else {
    country = findPhoneCountry(chosen) ?? findPhoneCountry(DEFAULT_PHONE_COUNTRY)!;
    // The country code typed without "+" ("91 98765 43210"), only when what's left is the right length.
    if (digits.startsWith(country.dial) && digits.length - country.dial.length >= country.min &&
      digits.length - country.dial.length <= country.max && digits.length > country.max) {
      digits = digits.slice(country.dial.length);
    }
  }

  if (!country) {
    if (digits.length < 8 || digits.length > 15 || digits.startsWith("0")) return { problem: "international" };
    return { problem: null, e164: digits };
  }

  // A leading trunk 0 ("07911 123456", "098765 43210") isn't part of the number.
  if (digits.startsWith("0") && digits.length > country.min) digits = digits.slice(1);
  if (digits.length < country.min || digits.length > country.max) return { problem: "length", country };
  if (!country.pattern.test(digits)) return { problem: "start", country };
  return { problem: null, country, e164: country.dial + digits };
}

/** One stored format, "+<code> <number>" ("+91 9876543210", "+44 7911123456"); null when the number isn't valid. */
export function normalizePhone(input: string, countryIso?: string | null): string | null {
  const check = checkPhone(input, countryIso);
  if (check.problem || !check.e164) return null;
  if (!check.country) return `+${check.e164}`;
  return `+${check.country.dial} ${check.e164.slice(check.country.dial.length)}`;
}

/** "10" or "9–10": how many digits a country's numbers have, for messages. */
export const phoneDigitsLabel = (country: PhoneCountry) =>
  country.min === country.max ? String(country.min) : `${country.min}–${country.max}`;

export interface PhoneMessages {
  phoneRequired: string;
  phoneCharacters: string;
  /** India's length message ("Must be 10 digits."). */
  phoneLength: string;
  /** India's first-digit message ("Must start with 5, 6, 7, 8 or 9."). */
  phoneStart: string;
  /** {country} and {digits}. */
  phoneCountryLength: string;
  /** {country}. */
  phoneCountryInvalid: string;
  phoneInternational: string;
}

export const PHONE_MESSAGES: PhoneMessages = {
  phoneRequired: "Phone number is required.",
  phoneCharacters: "Use digits only.",
  phoneLength: "Must be 10 digits.",
  phoneStart: "Must start with 5, 6, 7, 8 or 9.",
  phoneCountryLength: "{country} numbers have {digits} digits.",
  phoneCountryInvalid: "Check the number for {country}.",
  phoneInternational: "Add the country code, e.g. +49 1512 3456789.",
};

/** The message for a checked number, or null when it's fine. Missing messages fall back to PHONE_MESSAGES. */
export function phoneError(check: PhoneCheck, messages: Partial<PhoneMessages> = {}): string | null {
  const m = { ...PHONE_MESSAGES, ...Object.fromEntries(Object.entries(messages).filter(([, v]) => v)) };
  const fill = (text: string) =>
    check.country ? text.replaceAll("{country}", check.country.name).replaceAll("{digits}", phoneDigitsLabel(check.country)) : text;
  switch (check.problem) {
    case null:
      return null;
    case "required":
      return m.phoneRequired;
    case "characters":
      return m.phoneCharacters;
    case "international":
      return m.phoneInternational;
    case "length":
      return check.country?.iso === "IN" ? m.phoneLength : fill(m.phoneCountryLength);
    case "start":
      return check.country?.iso === "IN" ? m.phoneStart : fill(m.phoneCountryInvalid);
  }
}

/** Checks and words the problem in one go. */
export const validatePhone = (input: string, countryIso?: string | null, messages?: Partial<PhoneMessages>) =>
  phoneError(checkPhone(input, countryIso), messages);
