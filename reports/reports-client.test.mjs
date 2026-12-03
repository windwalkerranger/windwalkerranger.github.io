import test from "node:test";
import assert from "node:assert/strict";
import {ReportsClient,reportStatus,duration} from "./reports-client.js";
const user={access_token:"admin-token",refresh_token:"refresh-token",expires_in:3600,user:{id:"admin-id",email:"owner@example.com"}};
function reply(data,status=200,range="0-24/90"){return{ok:status>=200&&status<300,status,text:async()=>JSON.stringify(data),headers:{get:name=>name==="content-range"?range:null}};}
function storage(){const data=new Map();return{data,getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};}
function client(fetch,saved=storage()){return new ReportsClient({url:"https://example.supabase.co",key:"public-key",fetch,storage:saved});}
test("browser fetch keeps its required global receiver during sign-in",async()=>{
    const originalFetch=globalThis.fetch;
    try{
        globalThis.fetch=async function(url){
            assert.equal(this,globalThis,"Browser fetch must not receive ReportsClient as its receiver");
            return reply(url.includes("grant_type=password")?user:true);
        };
        const api=new ReportsClient({url:"https://example.supabase.co",key:"public-key",storage:storage()});
        await api.signIn("owner@example.com","test-only");
        assert.equal(api.session.user.id,"admin-id");
    }finally{globalThis.fetch=originalFetch;}
});
test("only the allowlisted account retains a dashboard session, separate from the game",async()=>{
    const saved=storage();
    const api=client(async(url,options)=>{
        if(url.includes("grant_type=password")){assert.deepEqual(JSON.parse(options.body),{email:"owner@example.com",password:"test-only"});return reply(user);}
        assert.match(url,/is_run_report_admin$/);assert.equal(options.headers.Authorization,"Bearer admin-token");return reply(true);
    },saved);
    await api.signIn("owner@example.com","test-only");
    assert.equal(saved.data.has("modecs.reportAdminSession"),true);
    assert.equal(saved.data.has("modecs.supabaseSession"),false);
    const denied=client(async url=>reply(url.includes("grant_type=password")?user:false));
    await assert.rejects(denied.signIn("owner@example.com","test-only"),/does not have report access/);
    assert.equal(denied.session,null);
});
test("run filtering uses pagination, date ranges, difficulty, world and version",async()=>{
    const api=client(async(url,options)=>{
        const query=new URL(url).searchParams;
        assert.equal(query.get("offset"),"25");assert.equal(query.get("limit"),"26");
        assert.equal(query.get("difficulty"),"eq.normal");assert.equal(query.get("world"),"eq.2");
        assert.equal(query.get("wave"),"eq.3");assert.equal(query.get("game_version"),"eq.v0.23.0");
        assert.equal(query.getAll("started_at").length,2);assert.equal(options.cache,"no-store");
        return reply(Array.from({length:26},(_,id)=>({id})),200,"25-50/90");
    });
    api.remember(user);
    const result=await api.listRuns({difficulty:"normal",world:"2",wave:"3",version:"v0.23.0",from:"2026-12-01",to:"2026-12-03"},1);
    assert.equal(result.rows.length,25);assert.equal(result.hasNext,true);assert.equal(result.page,1);assert.equal(result.total,90);
});
test("unfinished is an inactive open run, never an inferred death",()=>{
    const run={status:"playing",updated_at:new Date(1000).toISOString()};
    assert.equal(reportStatus(run,121001),"Unfinished");assert.equal(reportStatus(run,2000),"In progress");
    assert.equal(reportStatus({...run,status:"died"},200000),"Died");assert.equal(duration(239),"3:59");
});
test("a refresh finishing after sign-out cannot restore private access",async()=>{
    let resolveRefresh;
    const saved=storage(),api=client(url=>{
        if(url.includes("refresh_token"))return new Promise(resolve=>resolveRefresh=resolve);
        return Promise.resolve(reply(null));
    },saved);
    api.remember({...user,expires_at:1});
    const pending=api.getSession();
    await api.signOut();resolveRefresh(reply(user));
    await assert.rejects(pending,/session has ended/);assert.equal(api.session,null);assert.equal(saved.data.size,0);
});
test("an unauthorized restored account is discarded without querying reports",async()=>{
    const saved=storage(),api=client(async url=>{assert.match(url,/is_run_report_admin$/);return reply(false);},saved);
    api.remember(user);assert.equal(await api.restore(),false);assert.equal(api.session,null);
});
