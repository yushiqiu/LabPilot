const test = require("node:test");
const assert = require("node:assert/strict");
const { createStore } = require("../labpilot-store");

test("accounts isolate workspaces and analysis history", async () => {
  const store = createStore(":memory:");
  try {
    const a = await store.register({username:"researcher_a",password:"password123",email:"a@example.com",org:"Lab A"});
    const b = await store.register({username:"researcher_b",password:"password456",email:"b@example.com",org:"Lab B"});
    assert.equal(store.userForToken(a.token).id, a.user.id);
    assert.notEqual(a.user.id,b.user.id);
    await assert.rejects(store.login({username:"researcher_a",password:"wrongpass"}), /错误/);
    const ws = {experiments:[{id:"e1",runs:[{id:"r1"}]}],activeExperimentId:"e1"};
    assert.equal(store.saveWorkspace(a.user.id,0,ws).revision,1);
    assert.equal(store.getWorkspace(b.user.id).workspace,null);
    assert.equal(store.getWorkspace(a.user.id).workspace.experiments[0].runs[0].id,"r1");
    assert.throws(() => store.saveWorkspace(a.user.id,0,ws), /其他页面更新/);
    const analysis = store.addAnalysis(a.user.id,{experimentId:"e1",answer:"结论",recordRefs:["r1"],recordDigest:"digest"});
    assert.equal(store.listAnalyses(a.user.id,"e1").length,1);
    assert.equal(store.listAnalyses(b.user.id,"e1").length,0);
    assert.throws(() => store.updateAnalysis(b.user.id,analysis.id,{status:"采纳"}), /不存在/);
    assert.equal(store.updateAnalysis(a.user.id,analysis.id,{status:"采纳",note:"复核完成"}).status,"采纳");
    const lineage = { points:[{ id:"agent-0", title:"候选创新点", paperIds:["p1"] }], papers:[{ id:"p1", title:"来源" }] };
    store.addAnalysis(a.user.id,{experimentId:"e1",mode:"lineage",answer:"溯源结果",lineage});
    assert.deepEqual(store.listAnalyses(a.user.id,"e1").find(item => item.mode === "lineage").lineage,lineage);
    store.logout(a.token);
    assert.equal(store.userForToken(a.token),null);
  } finally {store.db.close();}
});
