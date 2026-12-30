import creatures from '../../../../rules_data_json/bestiary/02_common_creatures.json' with { type: 'json' }
import unusual from '../../../../rules_data_json/bestiary/03_unusual_creatures.json' with { type: 'json' }

// Discovery-only profiles. Keep these out of normal recruitment and matched play.
// Appendix G permits an Asset slot for an acquired guardian.
export const guardians = [...creatures.units, ...unusual.units].filter(u => u.points <= 75).map(u => ({
  key: 'guardian:' + u.name.toLowerCase().replaceAll(' ', '-'), name: u.name,
  source: 'guardian', category: 'Guardian', slots: ['A'], tags: u.tags,
  basePoints: u.points, baseModels: u.models, maxModels: u.models, stats: u.modelProfile,
  attacks: u.attackProfiles ?? [], abilities: u.abilities ?? [], groups: [], modelOptions: [],
}))

export function withGuardianProfiles(catalog) {
  return { ...catalog, unitsByKey: {
    ...catalog.unitsByKey, ...Object.fromEntries(guardians.map(entry => [entry.key, entry])),
  } }
}
