# A disposable MongoDB with no published ports, mounts or production credentials.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$container = docker run --rm -d --network none --tmpfs /data/db mongo:7
if ($container -notmatch '^[0-9a-f]{64}$') { throw 'Expected a new isolated container' }
try {
  Start-Sleep -Seconds 4
  docker exec $container mongosh --quiet fitpro_drill --eval '
    db.journal.createIndex({owner:1,day:1},{unique:true});
    db.journal.insertMany(Array.from({length:100},(_,i)=>({owner:i,day:1,ml:100+i})));
  '
  docker exec $container mongodump --quiet --db fitpro_drill --archive=/tmp/drill.archive
  $start = [Diagnostics.Stopwatch]::StartNew()
  docker exec $container mongorestore --quiet --archive=/tmp/drill.archive --nsFrom 'fitpro_drill.*' --nsTo 'fitpro_restore.*'
  docker exec $container mongosh --quiet fitpro_restore --eval '
    const rows = db.journal.find().sort({owner:1}).toArray();
    const unique = db.journal.getIndexes().some(i=>i.unique && i.key.owner===1 && i.key.day===1);
    if (!unique || rows.length!==100 || !rows.every((r,i)=>r.owner===i && r.day===1 && r.ml===100+i)) quit(1);
    print("Verified 100 restored records and compound uniqueness");
  '
  "Restore and verification took $($start.ElapsedMilliseconds) ms"
} finally {
  docker stop $container
}
