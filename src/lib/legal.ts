// Fill these in before launch. Until every field is set, the privacy and terms
// pages say they are drafts and ask search engines not to list them.
export const legal = {
  // Full legal name of the person or company running LetsGoo.
  operator: "",
  // Where people write to see, correct or delete their data.
  contactEmail: "",
  // Number and date of the CNDP receipt, e.g. "D-123/2027 of 15 January 2027".
  cndpReceipt: "",
  // Country where the database host stores the data. Its dashboard calls it the region.
  dataCountry: "",
};
export const legalUpdated = "31 December 2026";
export const legalReady = Object.values(legal).every((value) => value.trim());
// Stored with each new account as proof of what its owner agreed to.
export const termsVersion = "2026-12-31";
