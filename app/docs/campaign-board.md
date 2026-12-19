# Strategic campaign board — first playable map milestone

## Readiness audit (base main: 768c2fc)

The app has a functional foundation for running the party and Company, but the strategic campaign turn itself is currently GM-adjudicated. The campaign board is the next dependency for making politics, territory, exploration and warfare interact rather than adding more isolated character/equipment features.

| Subsystem | Before this milestone |
| --- | --- |
| Campaign workspace and membership | Live shared campaigns, GM membership approval, individual Hero drafts and GM-approved deployment snapshots. |
| Progression | Format-dependent Act/Turn advancement, earned and spent XP, bonus XP, committed Talents and paid deferred Develop Retraining. Exploration and Pivotal XP are entered manually. |
| Deployment and military organization | Shared owned formations, personal deployment caps, Patron/Doctrine slots and entitlements, equipment/cost resolution, GM-managed roster. The army-list Patron faction is not the Grand Faction. |
| Company economy | Shared Gold, GM awards and ledger, standing recruitment/equipment market, special acquisition proposals, crafting, enchanting, ranked workshop Qualities, random Boons/Banes and repairs. |
| Strategic turn | No complete seasonal Order/refresh/Supremacy or NPC Maneuver engine. The existing Develop opening is a limited retraining workflow. |
| Politics | Grand Faction decks, Agendas, Tasks, Council Influence, political trick, Act markers and neutral opportunities are defined in rules data but not yet connected to the turn. |
| Map and territory | Appendix O defines 11 Tri-Hex tiles and persistent geographic/political state; the app previously lacked a board. |
| Missions and consequences | Narrative/structured battles remain tabletop adjudicated. No unified mission outcome, discovery ledger, territorial dividend, movement/access, construction, or casualty/recovery engine connected to the map. |

## Use

1. Open any campaign as its GM, then choose **Strategic Board**.
2. Choose the allowed number and type of tiles for the campaign's format, the PC-affiliated Grand Faction, Principal Opposition, Founder's Legacy hex, and Party starting location. Other participating factions are independent powers.
3. The preview shows actual individual hexes and atlas resources, starting control, roads, Sites, and Force markers. Select a tile via any of its hexes to rotate it by 120 degrees within its triangular footprint or swap its slot with another tile. Recommended layouts are connected and place every Capital next to frontier territory. A GM may substitute frontier tiles of the same type. Review that all powers have meaningful strategic access before publishing.
4. Publish once. Members see the shared board in real time; only the GM can record outcomes. Select a hex to inspect control, derived Province, resources, Site, Improvement, Influence and strategic markers. Roads, river crossings, Bridges and coastline can be recorded using the actual displayed edge adjacency. Mark both coastal endpoints before recording a sea route.
5. Record actual game outcomes, not intentions. Select **Mark Site resolved** only after its successful mission. Place/move Party, Company and NPC Forces after adjudicating travel; the Company is unavailable in Act I. The active Task marker is a location reference only.
6. Continue to use the existing XP, Gold and inventory workflows to award, purchase and resolve rewards. Recording an Improvement does not automatically perform a Construct Order, pay costs, grant resource access, or change territory; when recording an established Frontier Outpost, also record the affiliated faction's control if the legal operation established it. No automatic rewards or movement rights arise from marker changes.

The GM may publish a board in an existing campaign; it starts at atlas defaults and does not infer earlier actions. If founding has occurred, the Company starts beside the Party and can be moved to its actual location. The layout and Grand Faction roles are fixed at publication. This version supports a connected stock footprint, slot swaps, and 120° H/A/B rotations, not arbitrary freeform tile placement. Coastlines, rivers and shipping connections are deliberately not inferred from location names.

## Data and permissions

`campaigns/{campaignId}/board/state` is a versioned, revision-numbered document. It stores placements in axial coordinates, mutable per-hex outcomes, undirected edges keyed by sorted hex IDs, coast sides, explicit sea-route endpoints, Party/Force/Task locations and political roles. Static names and resource symbols are read from `rules_data_json/campaign/12_tri_hex_atlas_and_territorial_development.json` rather than copied into storage. Provinces are derived from two-of-three Grand Faction political control, never from Influence or occupation.

`logic/board.js` contains pure geometry, initialization and action logic. `cloud/boardCloud.js` saves via Firestore transactions that require the current GM, active campaign and expected revision; no last-write-wins overwrite on stale map edits. Firestore rules allow members to read the singleton and only the active GM to create or update it, enforce revision and immutable setup, and allow GM cleanup when deleting a campaign. GM adjudication is trusted; the rules do not implement every individual game mechanic.

## Verification and deployment

From `app/`:

- `npm ci && npm test`
- `npm run build`
- Firestore integration test (with the Node 20 / Java 21-compatible Firebase CLI 14.27.0 and `@firebase/rules-unit-testing` installed): `firebase emulators:exec --project demo-rpg-market --only firestore "node scripts/firestore-board-rules.mjs"`

Deploy the updated Firestore rules and Hosting build together. An older rules deployment denies the new board collection. No migration of existing campaign documents is needed; the board document is created on first publication. This milestone does not change balances, character data or deployment calculations.

## Recommended next sequence

1. Seasonal campaign turn and Order hand: shared Year/Season derived from campaign position, available Order cards, Spring refresh, annual Supremacy, explicit chosen Order, Phase/Turn locks. Integrate the current Develop workflow without a second independent tracker.
2. Grand Faction Maneuvers, political Agendas and Stakes: target a real hex, snapshot Local Influence at declaration, record hidden/revealed commitments, neutral opportunities, exactly one Act marker, reward and Council Influence transition. Distinguish political victory from physical map consequences.
3. Operation resolution and ledgers: explicit movement paths (roads, Bridges, Port routes, passage rights), resource-access and construction transactions, Site/Discovery and XP receipts, provincial dividends once per Act, mission outcome and recovery. Do not duplicate the current economics or progression systems.
4. Opposition persistent forces/assets, alliances, operation log and final Act resolution. Only then consider optional tactical encounter tools; an automated tactical battle simulator is not required for a playable tabletop campaign.

## Reading the map and planning travel

**Find Party** centers the mint inset border and pin. The gold outline follows the selected hex independently. A white shield represents the Company and colored shields identify NPC Forces. Map labels are short aliases. The inspector, accessible names and tooltips preserve full atlas locations and permanent IDs. Toggle Resources to hide printed symbols. The expanded map key distinguishes printed Influence from Political Influence markers.

Open the role-specific turn guide for the current season, the council sequence and the seven Orders. Order availability is still tracked at the table. Selecting a hex shows context for Sites, political access and development. Use the inspector’s expandable sections for GM edits and geography.

**Travel range** previews one shortest ordinary land route to each numbered destination. Players can inspect Party and placed Company routes. The GM can also plan NPC Warfare and confirm moves. Gold circles indicate that the route needs a qualifying Road. Paths use actual shared edges and never count more than one extra step. Unbridged rivers, sea routes and exceptional passage are excluded from automatic routing. Check rights, occupation, available Orders and special effects at the table. Confirming movement updates only the selected marker’s destination. The board does not save the path or spend movement. The GM can still use manual placement for special routes and corrections.

The preview is local to each viewer. It uses the existing board document and permissions, with no migration or Firestore rules changes.
