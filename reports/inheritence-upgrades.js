// Stored numbers are purchased ranks, separate from gameplay skill ranks.
// New length builds report their derived milestone-fracture count separately.
const upgrades = [
    ["starting_level","Starting level",1,false],["revelations","Revelations",1,false],["starting_lives","Extra lives",1,false],
    ["outburst_size","Outburst size",3,true],["outburst_recharge","Outburst recharge",3,true],
    ["family_recharge","Family recharge",10,true],["family_size","Family size",3,true],
    ["magnate_pull","Magnate pull speed",3,true],["focus_duration","Focus duration",3,true],
    ["tether_length","Tether length",5,true],["tether_fractures","Tether fractures",1,false],["live_tethers","Active tethers",1,false],
    ["zone_appearance","Zone appearance speed",3,true],["zone_size","Capturable zone size",3,true],["stillness_time","Required stillness",-3,true],
    ["tunnel_recharge","Clear Path recharge",3,true],["tunnel_width","Clear Path width",3,true],
    ["shield_charges","Shield charges",1,false],["extra_life_reward","Extra-life reward",1,false],
    ["revenge_range","Revenge range",3,true],["revenge_minimum","Revenge minimum volley",1,false],
    ["survivalist_arc","Cautious Nature arc",3,true],["survivalist_recharge","Cautious Nature recharge",3,true],
    ["rip_and_tether","Rip and Tether upgrade rank",1,false],
    ["pack_mentality","Pack Mentality upgrade rank",1,false],
    ["sadistic","Sadistic upgrade rank",1,false],
    ["passive_aggressive_path","Passive Aggressive upgrade rank",1,false],
    ["mania_and_depression","Mania and Depression upgrade rank",1,false],
    ["family_bonds","Family Bonds upgrade rank",1,false],
    ["miracle_worker","Miracle Worker upgrade rank",1,false],
    ["vendetta","Vendetta upgrade rank",1,false],
    ["favored_child","Favored Child upgrade rank",1,false],
    ["at_peace_with_self","At Peace with Self upgrade rank",1,false],
    ["influential_parentage","Influential Parentage upgrade rank",1,false],
    ["polyamory","Polyamory upgrade rank",1,false],
    ["showboat","Showboat upgrade rank",1,false],
    ["structured_spiritualism","Structured Spiritualism upgrade rank",1,false],
    ["academics","Academics upgrade rank",1,false],
    ["curated_pleasures","Curated Pleasures upgrade rank",1,false],
    ["awareness","Awareness upgrade rank",1,false],
    ["preemptive_agression","Preemptive Aggression upgrade rank",1,false],
    ["curiosity_well_fed","Curiosity Well Fed upgrade rank",1,false],
    ["political_figure","Political Figure upgrade rank",1,false],
    ["foresight","Foresight upgrade rank",1,false],
    ["open_minded","Open Minded upgrade rank",1,false],
    ["tithe_collector","Tithe Collector upgrade rank",1,false],
    ["wrath_of_the_nerd","Wrath of the Nerd upgrade rank",1,false],
    ["glorious_anger","Glorious Anger upgrade rank",1,false],
    ["glee","Glee upgrade rank",1,false],
    ["temper_tantrum","Temper Tantrum upgrade rank",1,false],
    ["achiever","Achiever upgrade rank",1,false],
    ["zealous","Zealous upgrade rank",1,false],
    ["fallback_plans","Fallback Plans upgrade rank",1,false],
    ["influencer","Influencer upgrade rank",1,false],
    ["anger_well_fed","Anger Well Fed upgrade rank",1,false],
    ["at_their_expense","At Their Expense upgrade rank",1,false],
    ["communion","Communion upgrade rank",1,false],
    ["thrash_and_throe","Thrash and Throe upgrade rank",1,false],
    ["indulgence","Indulgence upgrade rank",1,false],
    ["for_the_greater_good","For the Greater Good upgrade rank",1,false],
    ["sixth_sense_combination","Sixth Sense upgrade rank",1,false],
    ["anger_management","Anger Management upgrade rank",1,false],
    ["traditions","Traditions upgrade rank",1,false],
    ["educated_suspicions","Educated Suspicions upgrade rank",1,false],
    ["meticulous_casing","Meticulous Casing upgrade rank",1,false],
    ["analytical","Analytical upgrade rank",1,false],
    ["guilt_tripping","Guilt Tripping upgrade rank",1,false],
    ["learn_from_mistakes","Learn from Mistakes upgrade rank",1,false]
];

export function inheritenceUpgrades(run) {
    const ranks=run.inheritence_upgrades;
    if(!ranks || typeof ranks!=="object" || Array.isArray(ranks))return null;
    const definitions=new Map(upgrades.map(([key,...details])=>[key,details]));
    const keys=[...definitions.keys(),...Object.keys(ranks).filter(key=>!definitions.has(key)).sort()];
    const rows=[];
    for(const key of keys) {
        const rank=ranks[key];
        if(!Number.isSafeInteger(rank)||rank<=0||rank>10)continue;
        const definition=definitions.get(key);
        rows.push({key,rank,label:definition?.[0]||key.replaceAll("_"," "),
            bonus:definition?(definition[1]>0?"+":"")+(rank*definition[1])+(definition[2]?"%":""):null});
    }
    return rows;
}
