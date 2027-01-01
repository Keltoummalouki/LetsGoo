import encodeQR from "qr";

// One small square for every dark part, with the empty edge that scanners need.
export function qrPath(text: string) {
  const rows = encodeQR(text, "raw", { border: 4, ecc: "medium" });
  const path = rows
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return { size: rows.length, path };
}
