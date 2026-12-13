import test from "node:test";
import assert from "node:assert/strict";
import {foodDistribution,killDistribution} from "./run-distributions.js";

test("older reports have unknown breakdowns, while tracked empty runs have known zero totals",()=>{
    assert.equal(foodDistribution({score:50}),null);
    assert.equal(killDistribution({enemies_killed:100,kill_sources:null}),null);
    assert.deepEqual(foodDistribution({score:0,food_sources:{normal:0}}),[]);
});
test("food and kill distributions show counts, percentages, ability names and unattributed totals",()=>{
    const food=foodDistribution({score:10,food_sources:{normal:5,harvest:3,tether:2}});
    assert.deepEqual(food.map(row=>[row.label,row.count,row.percent]),[["Normal food",5,50],["Harvest",3,30],["Tether",2,20]]);
    const kills=killDistribution({enemies_killed:10,kill_sources:{black_hole_projectile:4,tether_lightning:3}});
    assert.deepEqual(kills.map(row=>[row.key,row.count]),[["black_hole_projectile",4],["tether_lightning",3],["unattributed",3]]);
    assert.equal(kills[0].label,"Black Hole: released projectiles");
});
test("Black Hole captures appear as kills without being added again to the recorded total",()=>{
    const kills=killDistribution({enemies_killed:10,black_hole_captures:4,
        kill_sources:{black_hole_capture:4,outburst:6}});
    assert.equal(kills.reduce((sum,row)=>sum+row.count,0),10);
    const captures=kills.find(row=>row.key==="black_hole_capture");
    assert.equal(captures.label,"Black Hole: captures");assert.equal(captures.percent,40);
});

test("Revenge is explicit in new reports, older records remain readable and aliases never double-count",()=>{
    for(const counts of [{revenge:4},{critical_mass:4},{revenge:4,critical_mass:4}]) {
        const source={...counts,outburst:6};
        const kills=killDistribution({enemies_killed:10,kill_sources:source});
        assert.equal(kills.reduce((sum,row)=>sum+row.count,0),10);
        assert.deepEqual(kills.find(row=>row.key==="revenge"),{key:"revenge",label:"Revenge",count:4,percent:40});
        assert.deepEqual(source,{...counts,outburst:6},"Normalizing a historical report does not mutate its source");
    }
});

test("score bonuses do not become extra food in current reports",()=>{
    const run={game_version:"v0.47.5",score:20,food_sources:{normal:7,harvest:3}};
    assert.deepEqual(foodDistribution(run).map(row=>[row.key,row.count,row.percent]),[["normal",7,70],["harvest",3,30]]);
    assert.equal(foodDistribution({...run,game_version:"v0.47.4"}).find(row=>row.key==="unattributed").count,10,
        "Historical report interpretation is preserved");
});
