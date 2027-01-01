import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

export const homeCountry: CountryCode = "MA";

// The number if it is a real one. Without a country code, it belongs to the given country.
export function readPhone(text: string, country = homeCountry) {
  const phone = parsePhoneNumberFromString(text, { defaultCountry: country, extract: false });
  return phone?.isValid() ? phone : undefined;
}
