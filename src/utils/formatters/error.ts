export function formatCompactError(error: string, maxLength = 180) {
  const compact = error.replace(/\s+/g, " ").trim();

  if (compact.length <= maxLength) {
    return compact;
  }

  return `${compact.slice(0, maxLength)}...`;
}
