import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// Run immediately after run.ps1 on its disposable stack. Create a separate
// fixture with a random password, never load a credential from an environment.
const api = "http://127.0.0.1:33109/api/auth/";
const uri = "mongodb://127.0.0.1:37110/fitpro-bench-test";
const output = {
  head: execFileSync("git", ["rev-parse", "HEAD"], {encoding:"utf8"}).trim(),
  sourceTree: execFileSync("git", ["write-tree", "--prefix=src/"], {encoding:"utf8"}).trim(),
  started: new Date(), batches: [],
};
const email = crypto.randomUUID()+"@example.invalid";
const password = crypto.randomUUID();
async function post(path, body) {
  const start = performance.now();
  const response = await fetch(api+path, {
    method:"POST", redirect:"error", signal:AbortSignal.timeout(30000),
    headers:{"Content-Type":"application/json"}, body:JSON.stringify(body),
  });
  const json = await response.json();
  assert.equal(response.status,200);
  assert.equal(json.success,true);
  assert.ok(json.data.refreshToken);
  return {token: json.data.refreshToken, elapsed: performance.now()-start};
}

try {
  await mongoose.connect(uri);
  const users=mongoose.connection.collection("users");
  assert.equal(await users.countDocuments({email:/^bench\d+@example\.invalid$/}),1000);
  const account = await users.insertOne({
    email,fullName:"Session fixture",authProvider:"local",isVerified:true,
    role:"user",tokenVersion:0,password:await bcrypt.hash(password,12),
  });
  try {
    for(let trial=1;trial<=3;trial++){
      let {token}=await post("login",{email,password});
      for(const clients of [10,25,50]){
        const start=performance.now();
        const responses=await Promise.all(Array.from({length:clients},()=>post("refresh",{refreshToken:token})));
        const duration=performance.now()-start;
        const successors=new Set(responses.map(r=>r.token));
        assert.equal(successors.size,1);
        assert.ok(!successors.has(token));
        token=responses[0].token;
        const times=responses.map(r=>r.elapsed).sort((a,b)=>a-b);
        const percentile=p=>Number(times[Math.ceil(p*clients)-1].toFixed(2));
        output.batches.push({trial,clients,successors:successors.size,
          p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),
          rps:Number((clients*1000/duration).toFixed(2))});
      }
      await post("refresh",{refreshToken:token});
    }
    writeFileSync("coverage/sessions.json",JSON.stringify(output,null,2)+"\n");
  } finally {
    await users.deleteOne({_id:account.insertedId});
  }
} finally {
  await mongoose.disconnect();
}
