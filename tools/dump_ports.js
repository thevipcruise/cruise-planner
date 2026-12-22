// ports.js 의 좌표를 make_map.py 가 읽을 json 으로 뽑는다:  node tools/dump_ports.js > ports.json
const fs=require("fs"),path=require("path"),d=path.join(__dirname,"..");
const f=new Function(fs.readFileSync(d+"/data.js","utf8")+fs.readFileSync(d+"/ports.js","utf8")+";return {PORTS,ROUTES,REGION_PORTS};")();
const miss=Object.keys(f.PORTS).filter(k=>f.PORTS[k].lat===undefined); if(miss.length) console.error("좌표 없음:",miss);
process.stdout.write(JSON.stringify({ports:Object.fromEntries(Object.entries(f.PORTS).map(([k,p])=>[k,[p.lat,p.lon,p.grp,p.n]])),regions:Object.fromEntries(Object.entries(f.REGION_PORTS).map(([k,v])=>[k,v.ports])),routes:f.ROUTES.map(r=>r.days)}));
