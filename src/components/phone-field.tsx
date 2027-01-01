"use client";
import { useId } from "react";
import dynamic from "next/dynamic";
import type { PhoneInputProps } from "./phone-input";
import "./phone-field.css";

// The list of countries and their rules is large, so it loads once a form asks for a number.
const PhoneInput = dynamic(() => import("./phone-input"), {
  loading: () => <div className="phone-input" aria-busy="true" />,
});

// Gives the number in international form as soon as it is a real one.
export function PhoneField({ label, ...props }: { label: string } & Omit<PhoneInputProps, "id">) {
  const id = useId();
  return (
    <div className="phone-field">
      <label htmlFor={id}>{label}</label>
      <PhoneInput id={id} {...props} />
    </div>
  );
}
