// Compact offline projection of docs/equipment-review/graz-gyms.json.
// Membership coverage is user-selected, never inferred from a brand.
export const locations = [
  ["mcfit-center-west", "McFIT", "Graz Center West", "Straßgang", "Weblinger Gürtel 25"],
  ["fitinn-steirerhof", "FITINN", "Steirerhof–Jakominiplatz", "St. Leonhard", "Jakominiplatz 12"],
  ["fitinn-liebenau", "FITINN", "Graz Liebenau", "Liebenau", "Ivica-Osim-Platz 1"],
  ["clever-fit-europaplatz", "clever fit", "Graz-Europaplatz", "Lend", "Europaplatz 12"],
  ["clever-fit-wetzelsdorf", "clever fit", "Graz-Wetzelsdorf", "Wetzelsdorf", "Peter-Rosegger-Straße 25"],
  ["injoy-nord", "INJOY", "Graz Nord", "Gösting", "Wiener Straße 343"],
  ["injoy-ost", "INJOY", "Graz Ost", "Mariatrost", "Rettenbacher Straße 4b"],
  ["injoy-sued", "INJOY", "Graz Süd", "Puntigam", "Triester Straße 391"],
  ["champions-gym", null, "Champions Gym", "Liebenau", "Kasernstraße 86a"],
  ["best-fitness-graz", "BEST FITNESS", "Graz", "Wetzelsdorf", "Abstallerstraße 18"],
  ["speedfit-graz", "SPEEDFIT", "Graz", "Gries", "Lazarettgürtel 55"],
  ["vibes-leechgasse", "VIBES Fitness", "Leechgasse", "Geidorf", "Leechgasse 25"],
  ["vibes-suedtiroler-platz", "VIBES Fitness", "Südtiroler Platz", "Gries", "Südtiroler Platz 13"],
].map(([id, brand, branch, district, address]) => ({
  id, brand, branch, district, address, name: [brand, branch].filter(Boolean).join(' ')
})).sort((a,b) => a.district.localeCompare(b.district,'de') || a.name.localeCompare(b.name,'de'));

export const locationById = id => locations.find(place => place.id === id);
export function switchLocation(settings, id, plates) {
  if (id && !locationById(id)) return;
  const previous = settings.locationId || 'other';
  const saved = {...settings.plateInventories};
  if (Array.isArray(settings.gymPlates)) saved[previous] = settings.gymPlates;
  settings.locationId = id;
  settings.plateInventories = saved;
  const sizes = plates ?? saved[id || 'other'];
  if (sizes) settings.gymPlates = sizes;
  else delete settings.gymPlates;
}
