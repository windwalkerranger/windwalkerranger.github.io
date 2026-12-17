const foodLabels = {
    normal:"Normal food",harvest:"Harvest",tether:"Tether",maze:"Labyrinth rewards",
    spinner:"Spinner rewards",enrichment:"Enrichment",other:"Other food",indulgence:"Indulgence",dream:"Dreams"
};
const killLabels = {
    revenge:"Revenge",
    outburst:"Outburst",tether_lightning:"Tether lightning",black_hole_projectile:"Black Hole: released projectiles",
    black_hole_decay:"Black Hole: hazard decay",black_hole_capture:"Black Hole: captures",
    shield:"Shield",life_loss_blast:"Life-loss blast",other:"Other kills"
};

function distribution(counts,total,labels) {
    if(!counts || typeof counts!=="object" || Array.isArray(counts)) return null;
    total=Number.isSafeInteger(total)&&total>=0?total:0;
    const rows=[];
    let recorded=0;
    for(const [key,count] of Object.entries(counts)) {
        if(!Number.isSafeInteger(count)||count<0)continue;
        recorded+=count;
        if(count>0)rows.push({key,label:labels[key]||key.replaceAll("_"," "),count,percent:total?Math.min(100,count/total*100):0});
    }
    if(recorded<total)rows.push({key:"unattributed",label:"Unattributed",count:total-recorded,percent:(total-recorded)/total*100});
    return rows.sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
}

export const foodDistribution = run => {
    const [major,minor,patch]=String(run.game_version||"").replace(/^v/,"").split(".").map(Number);
    const separateScore=major>0||(major===0&&(minor>47||(minor===47&&patch>=5)));
    const counts=run.food_sources;
    let total=run.score;
    // New scores can include bonus points; source counts still represent real food.
    if(separateScore&&counts&&typeof counts==="object"&&!Array.isArray(counts))
        total=Object.values(counts).reduce((sum,count)=>sum+(Number.isSafeInteger(count)&&count>=0?count:0),0);
    return distribution(counts,total,foodLabels);
};
export const killDistribution = run => {
    let counts=run.kill_sources;
    if(counts&&typeof counts==="object"&&!Array.isArray(counts)) {
        counts={...counts};
        if((!Number.isSafeInteger(counts.revenge)||counts.revenge<0)&&Number.isSafeInteger(counts.critical_mass))
            counts.revenge=counts.critical_mass;
        delete counts.critical_mass;
    }
    return distribution(counts,run.enemies_killed,killLabels);
};
