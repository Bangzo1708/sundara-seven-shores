// The courier's chain of tasks. Each delivery carries the story one shore
// further around the continent, so finishing the game means crossing the
// whole open world: forest, snow, volcano, desert and both coasts.

export const QUESTS = [
  {
    id: 'lamp-oil', item: 'Crate of Lamp Oil', from: 'port', to: 'bramble',
    title: 'Oil for the Bramblewood Lamps',
    brief: 'Pick up the lamp oil at Port Lumen and carry it north to Bramblewood.',
    reward: 40,
  },
  {
    id: 'herbs', item: 'Bundle of Moonherbs', from: 'bramble', to: 'sunspire',
    title: 'Moonherbs for the Observatory',
    brief: 'The astronomers of Sunspire need moonherbs before the comet rises.',
    reward: 55,
  },
  {
    id: 'charts', item: 'Tube of Star Charts', from: 'sunspire', to: 'frost',
    title: 'Star Charts to Frosthaven',
    brief: 'Ride north over the river bridge and deliver the charts to Frosthaven.',
    reward: 70,
  },
  {
    id: 'crystals', item: 'Sack of Frost Crystals', from: 'frost', to: 'ember',
    title: 'Frost Crystals for the Forge',
    brief: 'Emberfall Forge tempers its steel in frost crystals. Mind the thorn sprites.',
    reward: 85,
  },
  {
    id: 'tools', item: 'Embersteel Tool Chest', from: 'ember', to: 'oasis',
    title: 'Tools Across the Dunes',
    brief: 'Carry the new tool chest south to the Oasis of Qamar.',
    reward: 100,
  },
  {
    id: 'spices', item: 'Crates of Dune Spices', from: 'oasis', to: 'coral',
    title: 'Spices for the Coral Market',
    brief: 'The Coral Market pays well for dune spices. Follow the coast road.',
    reward: 115,
  },
  {
    id: 'pearls', item: 'Chest of Coral Pearls', from: 'coral', to: 'port',
    title: 'Pearls Home to Port Lumen',
    brief: 'Bring the pearl chest west along the shore road, over the south bridge.',
    reward: 130,
  },
  {
    id: 'sunheart', item: 'The Sunheart Gem', from: 'port', to: 'sunspire',
    title: 'Light the Sunspire Beacon',
    brief: 'One last ride: set the Sunheart Gem atop Sunspire and wake the beacon.',
    reward: 200,
  },
];

// What the giver says when you collect, and the receiver when you arrive.
export const QUEST_LINES = {
  'lamp-oil': ['Mind the forest road, Wren. The lamps of Bramblewood are counting on you.', 'Lamp oil at last! Tonight the whole village glows.'],
  'herbs': ['Moonherbs, picked at midnight. The observatory will be thrilled.', 'Perfect leaves. The comet watch can begin!'],
  'charts': ['These charts map every star over Frosthaven. Guard them from the snow.', 'The northern sky, drawn true. Thank you, courier.'],
  'crystals': ['Frost crystals, cold as a held breath. The forge is waiting.', 'Hear that hiss? That is steel becoming legend.'],
  'tools': ['Embersteel tools, still warm. The oasis well-diggers need them.', 'Fine tools! The wells of Qamar will run sweet again.'],
  'spices': ['Dune spices, sealed against the sand. The market bell is ringing.', 'Ah, that scent! The Coral Market feasts tonight.'],
  'pearls': ['Coral pearls for the harbourmaster. The shore road is long but kind.', 'Pearls home safe. Port Lumen owes you a song, Wren.'],
  'sunheart': ['The Sunheart Gem, courier. Carry it to Sunspire and wake the beacon.', 'The beacon wakes! Every shore of Sundara can see it shine.'],
};

export function questAt(index) {
  return index >= 0 && index < QUESTS.length ? QUESTS[index] : null;
}

// The landmark the golden route should point at right now: the giver while
// your hands are empty, the receiver once the parcel is on your back.
export function questTargetId(quest, carrying) {
  if (!quest) return null;
  return carrying ? quest.to : quest.from;
}
