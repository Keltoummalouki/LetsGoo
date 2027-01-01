"use client";
import { useState } from "react";
import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js";
import { homeCountry, readPhone } from "@/lib/phone";
import { Dropdown } from "./dropdown";

const wrongNumber = "Check the number and its country code.";
const countries = getCountries().map((code) => ({
  code,
  label: `${code} +${getCountryCallingCode(code)}`,
}));

export type PhoneInputProps = {
  id: string;
  value: string;
  onChange: (phone: string) => void;
  required?: boolean;
  autoComplete?: string;
};
export default function PhoneInput({
  id,
  value,
  onChange,
  required,
  autoComplete = "off",
}: PhoneInputProps) {
  // A number saved before we checked them must not block the rest of a form.
  const [before] = useState(value);
  const [saved] = useState(() => readPhone(value));
  const [country, setCountry] = useState<CountryCode>(saved?.country ?? homeCountry);
  const [text, setText] = useState(saved?.country ? saved.formatNational() : value);
  const [left, setLeft] = useState(false);
  const phone = readPhone(text, country);
  const wrong = !!text && value !== before && !phone;
  // While someone is still typing, say nothing.
  const warned = wrong && left;
  const report = (text: string, country: CountryCode) =>
    onChange(readPhone(text, country)?.number ?? text.trim());
  return (
    <>
      <div className="phone-input">
        <Dropdown
          aria-label="Country calling code"
          value={country}
          onChange={(e) => {
            const chosen = e.target.value as CountryCode;
            setCountry(chosen);
            report(text, chosen);
          }}
        >
          {countries.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </Dropdown>
        <input
          id={id}
          // The browser then refuses to send the form, and says why.
          ref={(input) => input?.setCustomValidity(wrong ? wrongNumber : "")}
          type="tel"
          autoComplete={autoComplete}
          required={required}
          maxLength={40}
          aria-invalid={warned || undefined}
          aria-describedby={warned ? `${id}-hint` : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setLeft(false);
            report(e.target.value, country);
          }}
          onBlur={() => {
            setLeft(true);
            // A number typed or filled in with its own code moves the list to that country.
            if (!phone?.country) return;
            setCountry(phone.country);
            setText(phone.formatNational());
          }}
        />
      </div>
      {warned && (
        <small id={`${id}-hint`} className="tone-rose">
          {wrongNumber}
        </small>
      )}
    </>
  );
}
