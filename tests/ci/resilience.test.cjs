"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {retryRead,github}=require("../../.github/components/quality/workflows/retry-read.cjs");
const root=path.resolve(__dirname,"../..");
const workflow=name=>fs.readFileSync(path.join(root,".github/workflows",name+".yml"),"utf8");
test("transient reads back off, permanent failures and writes are not replayed",()=>{
    const waits=[];let calls=0;
    assert.equal(retryRead(()=>{if(++calls<4)throw Error("HTTP 503");return "ok";},{wait:ms=>waits.push(ms),notify:()=>{}}),"ok");
    assert.deepEqual(waits,[1000,2000,4000]);
    calls=0;assert.throws(()=>retryRead(()=>{calls++;throw Error("HTTP 403");},{wait:()=>{},notify:()=>{}}),/403/);assert.equal(calls,1);
    for(const method of ["POST","PATCH","DELETE"]){calls=0;assert.throws(()=>github(["api","--method",method,"example"],{},()=>{calls++;throw Error("HTTP 503");}),/503/);assert.equal(calls,1);}
    calls=0;assert.throws(()=>retryRead(()=>{calls++;throw Error("HTTP 429");},{wait:()=>{},notify:()=>{}}),/429/);assert.equal(calls,4);
});
test("draft and ready transitions run validation, while the required gate ignores reporting availability",()=>{
    const ci=workflow("ci");
    assert.match(ci,/types: \[opened, reopened, synchronize, ready_for_review, converted_to_draft\]/);
    assert.doesNotMatch(ci,/\.draft\b/);
    const gate=ci.split("\n  required:\n")[1].split("\n  report:\n")[0];
    assert.match(gate,/needs: \[validate, build\]/);assert.match(gate,/jq -e/);
    assert.doesNotMatch(gate,/execution\.cjs|continue-on-error|dependencyLoader/);
    assert.match(ci,/report:\n[\s\S]*continue-on-error: true/);
});
test("irreversible mutations are explicitly authorized and recheck the current source",()=>{
    const p=workflow("publish"),g=workflow("github"),m=workflow("maintenance");
    assert.match(p,/confirm_publication:\n[\s\S]*default: false/);
    assert.match(p,/authorize:\n[\s\S]*AUTHORIZED_SHA/);
    for(const name of ["archive and verify persistent copy","publish and verify model receipt","publish and verify approved post"]){
        const preceding=p.slice(0,p.indexOf("- name: "+name));
        assert.ok(preceding.lastIndexOf("verify current authorized source before mutation")>preceding.lastIndexOf("    steps:"));
    }
    assert.equal((g.match(/verify current authorized source before mutation/g)||[]).length,3);
    assert.match(m,/inputs\.confirm/);assert.match(m,/AUTHORIZED_SHA/);
});
test("queued writes cannot cancel one another and PR preview paths share a group",()=>{
    for(const name of ["publish","maintenance","review","preview","pr-summary","close"]){
        const s=workflow(name);assert.match(s,/queue: max/);assert.doesNotMatch(s,/cancel-in-progress: true/);
    }
    assert.match(workflow("preview"),/format\('ci-pr-\{0\}', inputs.preview_pr\)/);
    assert.match(workflow("ci"),/cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/);
});
