import test from "node:test";
import assert from "node:assert/strict";
import {inheritenceUpgrades} from "./inheritence-upgrades.js";

test("missing historical allocations differ from known empty allocations",()=>{
    for(const value of [undefined,null,[],false])assert.equal(inheritenceUpgrades({inheritence_upgrades:value}),null);
    assert.deepEqual(inheritenceUpgrades({inheritence_upgrades:{}}),[]);
    assert.deepEqual(inheritenceUpgrades({inheritence_upgrades:{starting_level:0,focus_duration:0}}),[]);
});
test("stored ranks show the correct current bonuses and remain distinct from gameplay skills",()=>{
    const run={skills:{outburst_size:2},inheritence_upgrades:{outburst_size:3,starting_lives:2,family_recharge:3,survivalist_arc:10}};
    assert.deepEqual(inheritenceUpgrades(run),[
        {key:"starting_lives",label:"Extra lives",rank:2,bonus:"+2"},
        {key:"outburst_size",label:"Outburst size",rank:3,bonus:"+9%"},
        {key:"family_recharge",label:"Family recharge",rank:3,bonus:"+30%"},
        {key:"survivalist_arc",label:"Cautious Nature arc",rank:10,bonus:"+30%"}
    ]);
    assert.equal(run.inheritence_upgrades.outburst_size,3);
});
test("all twenty paths are displayed, invalid ranks are ignored, and future paths retain their recorded rank",()=>{
    const keys=["starting_level","starting_lives","outburst_size","outburst_recharge","family_recharge","family_size",
        "magnate_pull","focus_duration","tether_fractures","live_tethers","zone_appearance","zone_size",
        "tunnel_recharge","tunnel_width","shield_charges","extra_life_reward","revenge_range","revenge_minimum",
        "survivalist_arc","survivalist_recharge"];
    assert.equal(inheritenceUpgrades({inheritence_upgrades:Object.fromEntries(keys.map(key=>[key,1]))}).length,20);
    assert.deepEqual(inheritenceUpgrades({inheritence_upgrades:{starting_level:-1,focus_duration:1.5,zone_size:"3",family_size:11,
        future_path:2}}),[{key:"future_path",label:"future path",rank:2,bonus:null}]);
});

test("new tether length ranks and milestone fractures display separately while historical fracture records stay valid",()=>{
    assert.deepEqual(inheritenceUpgrades({inheritence_upgrades:{tether_length:7,tether_fractures:2}}),[
        {key:"tether_length",label:"Tether length",rank:7,bonus:"+35%"},
        {key:"tether_fractures",label:"Tether fractures",rank:2,bonus:"+2"}
    ]);
    assert.deepEqual(inheritenceUpgrades({inheritence_upgrades:{tether_fractures:3}}),[
        {key:"tether_fractures",label:"Tether fractures",rank:3,bonus:"+3"}
    ]);
});

test("stillness reductions use a minus sign while old zone-size reports retain their historical bonus",()=>{
    assert.deepEqual(inheritenceUpgrades({inheritence_upgrades:{stillness_time:7,zone_size:0}}),[
        {key:"stillness_time",label:"Required stillness",rank:7,bonus:"-21%"}
    ]);
    assert.deepEqual(inheritenceUpgrades({inheritence_upgrades:{zone_size:10}}),[
        {key:"zone_size",label:"Capturable zone size",rank:10,bonus:"+30%"}
    ]);
});
