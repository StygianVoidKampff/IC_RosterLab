const reviewed = {
  Morte:[
    ['Skittering Skulls', 'movable', {other:'Only champions eligible for a Morte specialization.'}],
    ['Cacophony of Curses', 'movable'],
    ['Dodge This, Deaders!', 'movable', {role:'At most 5 non-Debuff champions',other:'Damage is zero above the role limit.'}]
  ],
  Turiel:[
    ['Iron Stomach', 'optional', {other:'CON 14+'}],
    ['Army of Bahamut', 'fixed', {alignment:'Lawful or Good only',other:'Turiel is fixed in slot 1.'}],
    ["DPS's Day Off", 'optional', {role:'No DPS champions'}]
  ],
  Widdle:[
    ['Dhampiric Nature', 'fixed'],
    ["Strahd's Test", 'optional'],
    ['A Widdle of This, A Widdle of That', 'fixed']
  ],
  Gromma:[
    ['Respectful Restraint', 'optional'],
    ['The Relentless Undead', 'optional'],
    ['A Grand Nandventure', 'required']
  ],
  Minthara:[
    ['Ex-True Soul of the Absolute', 'movable', {alignment:'Evil or Neutral only'}],
    ['Moonrise Escape', 'movable', {role:'Minthara is the only eligible Tank'}],
    ['Brand Value', 'movable']
  ],
  Sentry:[
    ["Strike While It's Hot", 'optional'],
    ['Ride-Along', 'fixed'],
    ['Tempered Foes', 'optional']
  ],
  Skylla:[
    ['Whispers of the Warlock', 'movable', {other:'Only Skylla and champions buffed by Whispers of Baba Yaga deal damage.'}],
    ['Nocturli', 'movable'],
    ['Twist of Fate', 'movable', {alignment:'Evil qualifies',role:'Debuff qualifies',other:'Any one qualifies. The third option is a qualifying gap in Skylla’s swapped ability scores.'}]
  ],
  'Jang Sao':[
    ['The Circle of Stars', 'fixed', {other:'Only slots with at most 2 adjacent slots deal damage.'}],
    ['Wise and Otherwise', 'movable', {other:'DEX 15+ or WIS 13+'}],
    ['Stars and Moons', 'movable']
  ],
  Vlahnya:[
    ['Inevitable Betrayal', 'optional'],
    ["Siren's Song", 'required', {other:'Only Vlahnya can land the first hit on her duplicate.'}],
    ['Undead Legends', 'optional']
  ],
  Lazaapz:[
    ["Lolth's Army", 'optional'],
    ['I Got This...', 'optional', {other:'INT 14 or lower, or Lazaapz.'}],
    ['Short Force Leader', 'fixed']
  ],
  Virgil:[
    ['Eye of the Storm', 'fixed', {other:'Only champions adjacent to Virgil deal damage.'}],
    ['An Inseparable Bond', 'required', {other:'WIS 12+. Kent can join via his link with Virgil.'}],
    ['Freak Weather Conditions', 'required']
  ],
  Penelope:[
    ['Half-Empty Crypts', 'optional'],
    ['Half-Full Outlook', 'required'],
    ['Half-Pint Friends', 'fixed', {alignment:'Good only'}]
  ],
  Kitiara:[
    ['Show No Mercy', 'movable', {other:'Only Kitiara and champions buffed by Merciless Resolve deal damage.'}],
    ['Trust Only Those You Control', 'movable', {other:'Unaffiliated or Heroes of the Lance only.'}],
    ['Conquest of the Blue Wing', 'movable', {alignment:'Evil only'}]
  ],
  Brig:[
    ['Dueling Bards', 'movable', {other:'Only Bards can damage the duergar bard.'}],
    ['Discordant Melodies', 'optional'],
    ['Musical Accompaniment', 'optional']
  ],
  Avren:[
    ['Costumed Fans', 'optional'],
    ['Next Time, Champions!', 'optional'],
    ['The Clone War', 'fixed']
  ],
  Dob:[
    ["Half-Orc's Charm", 'fixed', {other:'Slots adjacent to Dob deal no damage.'}],
    ['Making Friends', 'movable', {other:'CHA 17+ or DEX 17+'}],
    ['Skeletons! (on Strike)', 'movable']
  ]
};

const normalizedVariantName=name=>name.toLowerCase().replace(/[^a-z0-9]/g,'');

export function variantRestrictions(champion,variant){
  if(!variant)return null;
  const row=reviewed[champion]?.[variant.number-1];
  if(!row||normalizedVariantName(row[0])!==normalizedVariantName(variant.name))return null;
  return {requirement:row[1],...row[2]};
}
