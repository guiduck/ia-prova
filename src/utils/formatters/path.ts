export function formatCompactPath(inputPath: string | null, segmentCount = 3) {
  if (!inputPath) {
    return "Sem caminho";
  }

  return inputPath.split(/[\\/]/).slice(-segmentCount).join("/");
}
