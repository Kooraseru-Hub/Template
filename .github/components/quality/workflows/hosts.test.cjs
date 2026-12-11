"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {hosts,matrix}=require("./hosts.cjs");
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"native-hosts-"));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const write=(relative,content)=>{const file=path.join(root,relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,content);};
 return {root,write};
}
test("host matrix derives every test from the real host contracts",()=>{
 const entries=matrix();
 assert.deepEqual(entries.map(x=>x.id),hosts());
 for(const entry of entries){
  assert.equal(entry.file,entry.id+".exe");
  assert.equal(entry.expected[0],"Hello from the shared C application!");
  assert.equal(entry.expected.length,2);
 }
});
test("pure libraries need no host matrix, including when the optional directory is absent",t=>{
 const {root,write}=fixture(t);
 assert.deepEqual(matrix(root),[]);
 write("source/hosts/.gitkeep","");
 assert.deepEqual(matrix(root),[]);
});
test("a new host identity is discovered without editing the workflow; malformed hosts fail",t=>{
 const {root,write}=fixture(t);
 write("source/hosts/new-target/host.toml",'artifacts = ["build/artifacts/application/new-target.exe"]\ntest_runner = "windows-latest"\ntest_expected = "new test"\n');
 assert.throws(()=>matrix(root),/Incomplete host contract/);
 write("source/hosts/new-target/init.luau","return {}");
 assert.deepEqual(matrix(root),[{id:"new-target",runner:"windows-latest",file:"new-target.exe",expected:["Hello from the shared C application!","new test"]}]);
 write("source/hosts/new-target/host.toml",'artifacts = ["build/artifacts/application/new-target.exe"]\ntest_runner = "invalid"\ntest_expected = "new test"\n');
 assert.throws(()=>matrix(root),/Invalid native test runner/);
});

test("native command host coexists with existing Docker cross-build contracts", t => {
  const { root, write } = fixture(t);
  write("source/hosts/legacy/host.toml", 'artifacts = ["build/artifacts/application/legacy.exe"]\ntest_runner = "windows-latest"\ntest_expected = "legacy"\n');
  write("source/hosts/legacy/init.luau", "return {}");
  write("source/hosts/native/host.toml", 'architecture = "x86_64"\nartifacts = ["build/artifacts/application/native.tar"]\n');
  write("source/hosts/native/init.luau", "return {}");
  write("source/hosts/native/policy.toml", 'runner = "ubuntu-latest"\n');
  write("source/hosts/native/ci.json", JSON.stringify({
    version: 1, policy: "source/hosts/native/policy.toml", target: "native-x86_64",
    benchmark: false, prepare: ["node", "-v"], build: ["node", "-v"], test: ["node", "-v"],
  }));
  const entries = matrix(root);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].file, "legacy.exe");
  assert.equal(entries[1].mode, "native");
  assert.equal(entries[1].runner, "ubuntu-latest");
  assert.equal(entries[1].file, "native.tar");
  assert.equal(entries[1].cache_key, "");
});
