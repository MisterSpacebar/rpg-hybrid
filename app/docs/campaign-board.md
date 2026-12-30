# Strategic campaign board and seasonal Company Orders

## Original map readiness audit (base main 768c2fc)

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
5. Record actual game outcomes, not intentions. Use **Success** only after completing an eligible expedition. Place/move Party, Company and NPC Forces after adjudicating travel; the Company is unavailable in Act I. The active Task marker is a location reference only.
6. Use the existing XP, Gold and inventory workflows for adjustments outside Discovery claims, Commerce and Provincial Dividends. Recording an Improvement does not automatically perform a Construct Order, pay costs, grant resource access, or change territory; when recording an established Frontier Outpost, also record the affiliated faction's control if the legal operation established it. No automatic rewards or movement rights arise from marker changes.

The GM may publish a board in an existing campaign; it starts at atlas defaults and does not infer earlier actions. If founding has occurred, the Company starts beside the Party and can be moved to its actual location. The layout and Grand Faction roles are fixed at publication. This version supports a connected stock footprint, slot swaps, and 120° H/A/B rotations, not arbitrary freeform tile placement. Coastlines, rivers and shipping connections are deliberately not inferred from location names.

## Playing a campaign Turn

Open **Strategic Board** in the existing lobby. The shared hand works even before publishing a map. Publish the map to attach hex targets.

1. **Preparation Council** — Agree on the Stake and NPC Maneuvers at the table. Select an unused card for its Appendix A instructions and bonus preview. A player can type an objective, optionally select a map hex and press **Target**, then propose the Order. There is one shared suggestion. A replacement requires confirmation in the app. The GM can review and edit the proposal directly. The full GM hand starts collapsed. Choose **Select manually** for solo testing or an in-person decision.
2. **Company Operation** — The GM confirms one Order. This locks the card, objective and target across reloads and sessions. Selecting a saved target takes you to its hex without moving a marker. Resolve the operation and record changes on the board. Develop opens Talent Retraining under **Company & Projects**. Approve any request before opening Resolution Council.
3. **Resolution Council** — Record the result, one Act marker, NPC actions and upkeep. Use **GM Controls** for bonus XP and the sponsoring faction, and **Company & Projects** for Gold. Save the sponsor before entering Act II. Pass Council Influence at the table. Complete the Turn on the board. The app awards the existing 5 Turn XP and 5 XP upon entering Acts II–IV, subject to the 250 XP cap. The GM can now apply any paid Retraining and reapprove the Hero.

The first Order of each Year earns Supremacy. Later cards must exceed the highest number played that Year. In a Local campaign, playing 4, 1 and 3 leaves all three spent when Act II starts in Winter. Playing 5 then earns Supremacy. All seven cards return next Spring. Expand **Order history** to see prior decisions.

**Existing lobbies** — On first use midyear, the GM records one distinct Order for each earlier season of this Year. Any recorded Develop for this Year is preserved, including a current operation. This step does not replay XP, purchases, rewards or payments. Older Years have no reconstructed history. Use the updated client in every session.

**Scope** — The app tracks Orders, timing, Supremacy and progression. The GM handles political outcomes, project allowances, other Order effects, rewards and costs. A new Retraining approval with Develop Supremacy automatically charges 1 Gold instead of 2. Apply at most 1 further Gold of discount against other eligible Develop spending in the ledger. The combined cost cannot fall below 1 Gold. Explore Supremacy is handled in the Discovery draw. Commerce applies Favorable Terms at settlement. Other bonuses are instructions for the table.

## Commerce and regional access

1. **Propose Commerce** from the shared hand. Identify a market or describe one contract in the objective. Target a hex to preselect its resources. The GM confirms legal access and terms during the operation.
2. **Earn Income** puts 1 Gold per participating PC into the shared treasury, plus 1 Gold total for Supremacy. The initial count excludes the GM. Adjust the count for absent players or solo testing. Confirm a legitimate market, settlement or institution first. The affiliated Capital normally qualifies.
3. **Secure Contract** gives up that income for one agreement. Enter the source, obligations, duration and agreed Gold. Supremacy reduces one positive price by 1 Gold to a minimum of 1. Free agreements remain free. The GM can close an unsuccessful operation without payment. Check **Trade & dividends** and the shared treasury before making any manual adjustments.
4. **Hire a formation** from Act II with a sponsor. Confirm source, obligations, slots and deployment limits at the table. The app uses a resolved base profile at 1 Gold per 25 Points rounded up, unless the GM explicitly records a negotiated price. A temporary hire leaves inventory when its last Turn ends. Remove any expired selection in Deployment before saving that detachment again. Permanent units remain in the shared roster.
5. **Trade & dividends** records past settlements and active rights. End a right early here if the parties cancel it. Record existing rights from Politics or prior sessions without replaying costs or spending the current Order. Trade, recruitment rights and specialist services record the specific terms for table use. They do not unlock whole rosters or automate narrative effects.

### Reading the Supply Network

Expand **Regional access** to inspect Stone, Supply and Influence. Each eligible symbol grants one reusable point, capped at 3 per type. Select a source to see a route, or enable **Supply Network** and inspect a hex. Dashed green rings show reachable hexes. Solid green rings trace one shortest route. Travel range is a separate movement preview.

- A controlled affiliated primary Capital hex and controlled Supply Camps serve as bases. Designate another established base under **GM controls** when appropriate. Only affiliated control activates a base.
- Supply travels through affiliated, unclaimed or explicitly authorized territory. A printed symbol requires control of that exact hex or express rights to that symbol. A source agreement permits delivery at the endpoint. A passage agreement permits transit. Political Influence and Province majorities grant neither. Confirm Discovery rights in Discovery history. A disconnected source remains visible.
- Roads preserve ordinary passage restrictions. An unbridged river blocks that crossing. Mark a hex or individual crossing as blocked for supply when occupation, terrain or a ruling prevents passage. Force markers alone do not establish hostility.
- A recorded coastal route can connect two Ports subject to ordinary access. A maritime agreement authorizes that specific route and passage at its endpoints. It grants no printed resources or political ownership.

### Provincial Dividends

When entering Acts II, III and IV, review the participating PC count in Resolution Council. Each Province where the affiliated Grand Faction controls at least two hexes pays 1 Gold per participating PC. There is no Province cap. With no published map, enter the Province count from the table. The GM confirms the preview with the Act advance. The app saves the qualifying tiles and count with the payout, even when zero. Changing control later does not recalculate earlier Acts. Existing campaigns receive no retroactive payments.

The campaign, treasury ledger and any hire are updated together. All new writes use existing GM permissions. Players suggest Commerce through the normal Order proposal. No additional Firestore rule changes or map resets are required on top of the Discovery release. Update all connected clients before advancing.

## Exploring a Site

1. In Preparation Council, select **Explore**. Dashed blue rings and the Site list preview ordinary land reach, including the current hex and qualifying Roads. Choose a hex, press **Target**, then propose or confirm the Order. The GM adjudicates passage, special travel, mission eligibility and challenges. An expedition never moves the Party automatically.
2. During the operation, inspect the destination. The GM records **Failure**, **Scout only** or **Success**. Failure and scouting leave an unresolved Site open and give no rewards. Reconnaissance can also target an ordinary hex. For a different Order or an additional Site, the GM must confirm that a separate mission qualifies.
3. Success saves one shared draw from Appendix G. With Explore Supremacy the group chooses between two cards when available. A player shares the choice or the GM selects for the table. The other card stays in the pool. Reloading keeps the same reveal. Complete the claim before opening Resolution Council.
4. The GM confirms any equipment, formation, contact or other choices. The claim marks the Site resolved and awards 5 bonus XP per PC up to the existing cap. The app records Gold, inventory and any discovered source together with the Site. The ordinary Turn award remains separate. Do not enter the same XP or Gold again.
5. Expand **Discovery history** to revisit outcomes and conditions. Confirm or suspend resource access after checking agreements and supply. A blue resource stays on the map even when disconnected. Political control and political Influence markers are unchanged. The map checks supply routes automatically. The GM still handles Workshop payments and actual movement.

**Special cases** — Before committing the Order, the GM can use **Site setup and past rewards** to set a fixed reward with an optional Gold amount. Record any additional named effect at the table. Fixed rewards do not spend a card. An empty deck normally awards 2 Gold. For older campaigns use **Record past result** to retire an already claimed card without replaying payouts. Existing resolved flags are respected. Unknown prior cards cannot be inferred.

**Inventory and rights** — Equipment comes from existing profiles with a combined 75 Point limit. Buried Arsenal limits the cache to ordinary items or applies its immediate credit to one base formation. The app treats non-Elite, non-Unique ordinary troops outside Artillery and Large Assets as Regular candidates, subject to GM approval. Guardian’s Rest uses eligible bestiary profiles up to 75 Points as Assets in the campaign roster only. Fallen Banner reserves a named non-Core profile for a later paid recruitment through Recruit or a qualifying agreement. Both the Banner and Lost Forge benefits expire after the following Act. Record the Workshop discount once after applying it to a legal construction payment. The Waystone provides one assisted passage. Record its use and the actual movement separately.

## Data and permissions

`campaigns/{campaignId}/board/state` is a versioned, revision-numbered document. It stores placements in axial coordinates, mutable per-hex outcomes, undirected edges keyed by sorted hex IDs, coast sides, explicit sea-route endpoints, Party/Force/Task locations and political roles. Static names and resource symbols are read from `rules_data_json/campaign/12_tri_hex_atlas_and_territorial_development.json` rather than copied into storage. Provinces are derived from two-of-three Grand Faction political control, never from Influence or occupation.

`logic/board.js` contains pure geometry, initialization and action logic. `cloud/boardCloud.js` saves via Firestore transactions that require the current GM, active campaign and expected revision; no last-write-wins overwrite on stale map edits. Firestore rules allow members to read the singleton and only the active GM to create or update it, enforce revision and immutable setup, and allow GM cleanup when deleting a campaign. GM adjudication is trusted; the rules do not implement every individual game mechanic.

The campaign document stores a bounded Order history (at most 33 Turns), the phase and an optional player proposal. History records use absolute Turn indices. The app derives season, Year and Supremacy from those indices and campaign format. GM transactions validate the current position and phase and update XP together with advancement. Members may only suggest an Order during preparation. The proposal rule checks identity, revision, Turn, text length, card range and any target against the published board. The GM confirms a legal Order through the app.

The campaign document also stores expedition history, a pending reveal and the optional player choice. Members can only select a card from an active two-card reveal. GM transactions compare revisions and the current Turn before applying a claim to the campaign, board, inventory and Gold ledger. The remaining deck is the set of Appendix G cards absent from the claimed and imported history.

## Verification and deployment

From `app/`:

- `npm ci && npm test`
- `npm run build`
- Firestore integration test (with the Node 20 / Java 21-compatible Firebase CLI 14.27.0 and `@firebase/rules-unit-testing` installed): `firebase emulators:exec --project demo-rpg-market --only firestore "node scripts/firestore-board-rules.mjs"`

Deploy the updated Firestore rules before the Hosting build. Previous rules will reject shared Discovery choices. No database migration or map reset is needed.

## Recommended next sequence

1. Grand Faction Maneuvers, political Agendas and Stakes: target a real hex, snapshot Local Influence at declaration, record hidden/revealed commitments, neutral opportunities, exactly one Act marker, reward and Council Influence transition. Distinguish political victory from physical map consequences.
2. Operation resolution and ledgers: explicit movement paths (roads, Bridges, Port routes, passage rights), construction transactions using regional access, mission outcome and recovery. Do not duplicate the current economics or progression systems.
3. Opposition persistent forces/assets, alliances, operation log and final Act resolution. Only then consider optional tactical encounter tools; an automated tactical battle simulator is not required for a playable tabletop campaign.

## Reading the map and planning travel

**Find Party** centers the mint inset border and pin. The gold outline follows the selected hex independently. A white shield represents the Company and colored shields identify NPC Forces. Map labels are short aliases. The inspector, accessible names and tooltips preserve full atlas locations and permanent IDs. Toggle Resources to hide printed symbols. The expanded map key distinguishes printed Influence from Political Influence markers.

Open the role-specific turn guide for the council sequence. The shared hand tracks Order availability. Selecting a hex shows context for Sites, political access and development. Use the inspector’s expandable sections for GM edits and geography.

**Travel range** previews one shortest ordinary land route to each numbered destination. Players can inspect Party and placed Company routes. The GM can also plan NPC Warfare and confirm moves. Gold circles indicate that the route needs a qualifying Road. Paths use actual shared edges and never count more than one extra step. Unbridged rivers, sea routes and exceptional passage are excluded from automatic routing. Check rights, occupation, available Orders and special effects at the table. Confirming movement updates only the selected marker’s destination. The board does not save the path or spend movement. The GM can still use manual placement for special routes and corrections.

The travel preview is local to each viewer and uses the existing board document and permissions.
