const US_STATES = new Set(
  (
    'al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc ' +
    'alabama alaska arizona arkansas california colorado connecticut delaware florida georgia hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada ohio oklahoma oregon pennsylvania tennessee texas utah vermont virginia wisconsin wyoming usa us uk canada australia'
  ).split(' ')
);
for (const name of [
  'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'rhode island',
  'south carolina', 'south dakota', 'washington', 'west virginia', 'united states', 'united kingdom',
]) {
  US_STATES.add(name);
}

/** "Miami, Florida, Tampa, FL" → ["Miami, Florida", "Tampa, FL"] */
function splitSingleLine(line: string): string[] {
  const cities: string[] = [];
  for (const part of line.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (cities.length > 0 && US_STATES.has(part.toLowerCase())) cities[cities.length - 1] += `, ${part}`;
    else cities.push(part);
  }
  return cities;
}

/** Parse a list of cities: one per line (or separated by ";"), or one comma-separated line. */
export function parseCityList(raw: string): string[] {
  const lines = raw
    .split(/[\n;]+/)
    .map((s) => s.trim().replace(/^[,\s]+|[,\s]+$/g, ''))
    .filter(Boolean);
  const parts = lines.length === 1 ? splitSingleLine(lines[0]) : lines;
  const seen = new Set<string>();
  return parts.filter((city) => {
    const key = city.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
