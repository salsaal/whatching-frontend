import {
  type Country,
  getCountryCallingCode,
  isSupportedCountry
} from "react-phone-number-input/input";

/**
 * A two-letter country ("US") as the phone field's starting country:
 * its calling code and ISO. null for a missing or unknown country.
 */
export const phoneCountryFor = (iso?: string | null) => {
  const country = iso?.trim().toUpperCase();
  if (!country || !isSupportedCountry(country)) return null;
  return {
    countryIso: country,
    countryCode: `+${getCountryCallingCode(country as Country)}`
  };
};
