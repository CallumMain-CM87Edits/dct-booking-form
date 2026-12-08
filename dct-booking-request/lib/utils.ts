export function generateBookingReference(brand: string, year: number = new Date().getFullYear()): string {
  const brandCode = brand.replace(/[^a-zA-Z0-9]/g, "");
  const sequence = Math.floor(Math.random() * 900) + 10;
  return `${brandCode}-${year}-${sequence}`;
}
