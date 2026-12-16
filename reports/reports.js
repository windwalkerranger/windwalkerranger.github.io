import { ReportsClient, PAGE_SIZE, reportStatus, duration, humanize } from "./reports-client.js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";
import { foodDistribution, killDistribution } from "./run-distributions.js";
import { inheritenceUpgrades } from "./inheritence-upgrades.js";
const client=new ReportsClient({url:SUPABASE_URL,key:SUPABASE_PUBLISHABLE_KEY});
const $=id=>document.getElementById(id);
const date=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}):"—";
let page=0,hasNext=false,loadNumber=0,rows=[],playerFilter=null;
const groups=[
    ["survivalist","Cautious Nature",[["sixth_sense","Sixth Sense"],["paranoia","Paranoia"]]],
    ["revenge","Revenge",[["cold_dish_of_revenge","Take It Too Far"],["simmering_anger","Simmering Anger"],["chain_reaction","Collateral (legacy)"]]],
    ["outburst","Outburst",[["outburst_size","Size"],["outburst_buildup","Buildup"]]],
    ["shelter","Shelter",[["shelter_size","Size"],["shelter_twin","Twin"]]],
    ["magnate","Magnate",[["magnetic","Magnetic"],["opportunist","Opportunist"]]],
    ["focus","Focus",[["stretch","Stretch"],["attention","Attention"]]],
    ["tether","Tether",[["liberation","Liberation"],["plans_within_plans","Plans Within Plans"],["enrichment","Enrichment"]]],
    ["still_water","Still Water",[["run_deep","Run Deep"],["bureaucracy","Bureaucracy"]]],
    ["tunnel_vision","Clear Path",[["breathing_room","Breathing Room"],["inner_peace","Inner Peace"]]],
    ["quality_of_life","Quality of Life",[["socially_dominant","Socially Dominant"],["positive_discrimination","Positive Discrimination"],["no_pressure","No Pressure"],["legal_consultants","Legal Consultants"]]]
];
const combinations=[
    ["rip_and_tether","Rip and Tether"],["wrath_of_the_nerd","Wrath of the Nerd"],
    ["pack_mentality","Pack Mentality"],["glorious_anger","Glorious Anger"],["sadistic","Sadistic"],["glee","Glee"],
    ["passive_aggressive_path","Passive Aggressive"],["blackmail","Temper Tantrum"],
    ["passive_aggressive_echo","Mania and Depression (Outburst + Cautious Nature)"],["achiever","Achiever"],
    ["family_bonds","Family Bonds"],["show_off","Show Off"],["miracle_worker","Miracle Worker"],
    ["zealous","Zealous"],["vendetta","Vendetta"],["fallback_plans","Fallback Plans"],["favored_child","Favored Child"],
    ["insurance_policy","Influencer"],["at_peace_with_self","At Peace With Self"],["anger_well_fed","Anger Well Fed"],
    ["influential_parentage","Influential Parentage"],["tuition","At Their Expense"],["polyamory","Polyamory"],
    ["communion","Communion"],["blood_feud","Showboat"],["analytical","Analytical"],
    ["structured_spiritualism","Structured Spiritualism"],["thrash_and_throe","Thrash and Throe"],["academics","Academics"],["indulgence","Indulgence"],
    ["curated_pleasures","Curated Pleasures"],["for_the_greater_good","For the Greater Good"],["awareness","Awareness"],
    ["sixth_sense_combination","Sixth Sense"],["preemptive_agression","Preemptive Agression"],["anger_management","Anger Management"],
    ["curiosity_well_fed","Curiosity Well Fed"],["traditions","Traditions"],["political_figure","Political Figure"],
    ["educated_suspicions","Educated Suspicions"],["foresight","Foresight"],["learn_from_mistakes","Learn From Mistakes"],["open_minded","Open Minded"],["meticulous_casing","Meticulous Casing"],["tithe_collector","Tithe Collector"]
];
groups.push(...combinations.map(([key,name])=>[key,name,[]]));
function text(tag,value,className){const element=document.createElement(tag);element.textContent=value;if(className)element.className=className;return element;}
function setLoggedIn(yes){$("login").hidden=yes;$("dashboard").hidden=!yes;$("account").hidden=!yes;if(yes)$("account-name").textContent=client.session.user.email;}
function clearRows(){rows=[];$("runs").replaceChildren();$("result-count").textContent="";$("empty").hidden=true;$("details").close();$("detail-facts").replaceChildren();$("detail-skills").replaceChildren();$("detail-inheritence").replaceChildren();$("detail-food-sources").replaceChildren();$("detail-kill-sources").replaceChildren();$("detail-captures").textContent="";}
function renderDistribution(id,items,emptyText){
    const target=$(id);target.replaceChildren();
    if(items===null){target.append(text("p","Source breakdown was not recorded for this older run.","muted"));return;}
    if(!items.length){target.append(text("p",emptyText,"muted"));return;}
    for(const item of items){
        const row=text("div","","distribution-row"),label=text("div","","distribution-label");
        label.append(text("span",item.label),text("span",item.count+" · "+item.percent.toFixed(1)+"%"));
        const track=text("div","","distribution-track"),fill=text("span","");fill.style.width=item.percent+"%";
        track.append(fill);row.append(label,track);target.append(row);
    }
}
function busy(yes){$("refresh").disabled=yes;$("previous").disabled=yes||page===0;$("next").disabled=yes||!hasNext;}
function showDetails(run){
    $("detail-title").textContent=run.player_name+" · "+reportStatus(run);
    renderDistribution("detail-food-sources",foodDistribution(run),"No food collected.");
    renderDistribution("detail-kill-sources",killDistribution(run),"No enemies killed.");
    $("detail-captures").textContent=Number.isSafeInteger(run.black_hole_captures)?
        "Black Hole captures: "+run.black_hole_captures+(run.kill_sources?.black_hole_capture!==undefined?
            ". Included in total kills.":". Not yet included in this older report's kills."):"";
    const facts=$("detail-facts");facts.replaceChildren();
    for(const [label,value] of [["Player ID",run.user_id],["Run ID",run.id],["Started",date(run.started_at)],["Finished",date(run.ended_at)],["Last check-in",date(run.updated_at)],["Version",run.game_version],["Difficulty",humanize(run.difficulty)],["Reached","World "+run.world+", wave "+run.wave],["Time survived",duration(run.survived_seconds)],["Score",run.score],["Enemies killed",run.enemies_killed],["Lives remaining",run.lives],["Cause of death",run.death_cause?humanize(run.death_cause):"—"]]){facts.append(text("dt",label),text("dd",String(value)));}
    const skills=$("detail-skills");skills.replaceChildren();
    const build={...run.skills,revenge:run.skills?.revenge??run.skills?.critical_mass??0};
    const [major,minor,patch]=(run.game_version||"").replace(/^v/,"").split(".").map(Number);
    const reworkedPaths=major>0||(major===0&&minor>=47);
    const guiltTripping=major>0||(major===0&&(minor>47||(minor===47&&patch>=2)));
    for(const [base,name,legacyUpgrades] of groups){
        let upgrades=legacyUpgrades;
        if(reworkedPaths){
            if(base==="magnate")upgrades=[["magnetic","Magnetic"],["legal_consultants","Legal Consultants"]];
            if(base==="focus")upgrades=[["stretch","Stretch"],["opportunist","Opportunist"]];
            if(base==="quality_of_life"){
                upgrades=legacyUpgrades.filter(([key])=>key!=="legal_consultants");
                if(Object.hasOwn(build,"inherited_power"))upgrades=upgrades.map(([key,label])=>key==="socially_dominant"?["inherited_power","Inherited Power"]:[key,label]);
            }
        }
        if(!build[base])continue;
        const card=text("section","","skill");card.append(text("h4",guiltTripping&&base==="show_off"?"Guilt Tripping":name));
        const ranks=upgrades.filter(([key])=>build[key]>0).map(([key,label])=>label+" "+(["","I","II"][build[key]]||build[key]));
        card.append(text("p",ranks.length?ranks.join(" · "):(upgrades.length?"Base power":"Skill combination")));skills.append(card);
    }
    if(!skills.children.length)skills.append(text("p","No skills unlocked yet.","muted"));
    const inheritence=$("detail-inheritence");inheritence.replaceChildren();
    const allocations=inheritenceUpgrades(run);
    if(allocations===null)inheritence.append(text("p","Inheritence upgrades were not recorded for this older run.","muted"));
    else if(!allocations.length)inheritence.append(text("p","No Inheritence upgrades allocated.","muted"));
    else for(const upgrade of allocations){
        const card=text("section","","skill");card.append(text("h4",upgrade.label));
        card.append(text("p","Rank "+upgrade.rank+(upgrade.bonus?" · "+upgrade.bonus:"")));inheritence.append(card);
    }
    $("details").showModal();
}
function render(){
    const table=$("runs");table.replaceChildren();
    for(const run of rows){
        const row=document.createElement("tr");row.append(text("td",date(run.started_at)));
        const player=document.createElement("td"),link=text("button",run.player_name,"player-link");
        link.type="button";link.addEventListener("click",()=>{playerFilter={id:run.user_id,name:run.player_name};load(0);});
        player.append(link,text("span",run.user_id.slice(0,8),"player-id"));row.append(player);
        row.append(text("td",humanize(run.difficulty)),text("td",run.world+" / "+run.wave));
        const status=reportStatus(run),cell=document.createElement("td");cell.append(text("span",status,"badge "+status.toLowerCase().replaceAll(" ","-")));row.append(cell);
        for(const value of [duration(run.survived_seconds),run.score,run.enemies_killed,run.death_cause?humanize(run.death_cause):"—"])row.append(text("td",String(value)));
        const action=document.createElement("td"),button=text("button","View","quiet row-details");button.type="button";button.addEventListener("click",()=>showDetails(run));action.append(button);row.append(action);table.append(row);
    }
    $("empty").hidden=rows.length!==0;$("page").textContent="Page "+(page+1);
    $("player-filter").hidden=!playerFilter;$("player-filter").textContent=playerFilter?"Player: "+playerFilter.name+" ×":"";
}
async function load(requestedPage=page){
    const ticket=++loadNumber;busy(true);$("report-message").textContent="Loading reports…";
    const filters=Object.fromEntries(new FormData($("filters")));if(playerFilter)filters.playerId=playerFilter.id;
    try{
        const result=await client.listRuns(filters,requestedPage);if(ticket!==loadNumber)return;
        rows=result.rows;page=result.page;hasNext=result.hasNext;render();
        $("result-count").textContent=rows.length?(page*PAGE_SIZE+1)+"–"+(page*PAGE_SIZE+rows.length)+(result.total!==null?" of "+result.total+" runs":" runs"):"0 runs";
        $("report-message").textContent="";
    }catch(error){if(ticket!==loadNumber)return;clearRows();$("report-message").textContent=error.message;if(!client.session){setLoggedIn(false);$("login-message").textContent=error.message;}}
    finally{if(ticket===loadNumber)busy(false);}
}
$("login-form").addEventListener("submit",async event=>{
    event.preventDefault();$("sign-in").disabled=true;$("login-message").textContent="Signing in…";
    try{await client.signIn($("email").value,$("password").value);$("password").value="";setLoggedIn(true);$("login-message").textContent="";await load(0);}
    catch(error){$("login-message").textContent=error.message;}
    finally{$("sign-in").disabled=false;}
});
$("sign-out").addEventListener("click",async()=>{loadNumber++;clearRows();setLoggedIn(false);$("login-message").textContent="";await client.signOut();});
$("filters").addEventListener("submit",event=>{event.preventDefault();load(0);});
$("clear").addEventListener("click",()=>{$("filters").reset();playerFilter=null;load(0);});
$("player-filter").addEventListener("click",()=>{playerFilter=null;load(0);});
$("refresh").addEventListener("click",()=>load());
$("previous").addEventListener("click",()=>{if(page>0)load(page-1);});
$("next").addEventListener("click",()=>{if(hasNext)load(page+1);});
$("close-details").addEventListener("click",()=>$("details").close());
(async()=>{try{if(await client.restore()){setLoggedIn(true);await load(0);}}catch(error){$("login-message").textContent=error.message;}})();
