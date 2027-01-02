import type { BusinessLead } from '../types';

/** Links a lead's row to its details, so focus can go back to the row. */
export const rowId = (id: string) => `lead-${id}`;

export function rankText(lead: BusinessLead): string {
  return lead.mapsRank ? `#${lead.mapsRank} on Maps` : 'Maps rank unknown';
}

export const PROFILES = [
  ['facebook', 'Facebook'],
  ['instagram', 'Instagram'],
  ['linkedin', 'LinkedIn'],
  ['twitter', 'Twitter'],
  ['tiktok', 'TikTok'],
  ['yelp', 'Yelp'],
  ['yellowpages', 'Yellow Pages'],
  ['bbb', 'BBB'],
  ['angi', 'Angi'],
  ['thumbtack', 'Thumbtack'],
  ['manta', 'Manta'],
  ['foursquare', 'Foursquare'],
  ['mapquest', 'MapQuest'],
] as const;

export const profilesOf = (lead: BusinessLead) => PROFILES.filter(([key]) => lead[key]);
