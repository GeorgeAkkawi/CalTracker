/** Returns today's date as YYYY-MM-DD using the device's LOCAL timezone. */
export function localDateStr(d: Date = new Date()): string {
  return (
    `${d.getFullYear()}-` +
    `${String(d.getMonth() + 1).padStart(2, '0')}-` +
    `${String(d.getDate()).padStart(2, '0')}`
  );
}
