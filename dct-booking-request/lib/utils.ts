export function generateBookingReference(brand: string, year: number): string {
  const prefix = brand === "E-FWD" ? "EFWD" : "EV";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (let i = 0; i < bytes.length; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${year}-${suffix}`;
}
