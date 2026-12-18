/* 虛構出生資料，僅供曆法規則測試。不是任何真人的生辰。 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import vm from 'vm';

const sandbox={};
vm.runInNewContext(fs.readFileSync(new URL('../calendar.js',import.meta.url),'utf8'),sandbox);
const CAL=sandbox.CAL;

function pillars(y,m,d,hh,mm,lon){return CAL.fromSolar(y,m,d,hh,mm,lon).pillars.join(' ');}
function parts(y,m,d,hh,mm,lon){
 const J=CAL.birthJd(y,m,d,hh,mm,lon),A=CAL.jieAround(J);
 return {J,L:CAL.sunLon(J+69/86400),prev:A.prev,next:A.next,prevLmt:CAL.jdToParts(A.prev.J,lon),nextLmt:CAL.jdToParts(A.next.J,lon)};
}
function mins(p){return p.h*60+p.mi;}

test('波特蘭 2026-10-07 22:10 地方平時：寒露前、日柱進一位、亥時從乙起',()=>{
 const r=CAL.fromSolar(2026,10,7,22,10,-122.68);
 assert.equal(r.pillars.join(' '),'丙午 丁酉 乙卯 丁亥');
 assert.equal(r.west,true);
 assert.match(r.note,/東經 70° 以西日柱干支進一位（日期不動）/);
 const b=parts(2026,10,7,22,10,-122.68);
 assert.equal(b.next.n,'寒露');
 assert.ok(b.next.J>b.J,'出生在寒露之前，月柱才是酉月');
 assert.equal(b.nextLmt.y,2026);
 assert.equal(b.nextLmt.m,10);
 assert.equal(b.nextLmt.d,7);
 assert.equal(b.nextLmt.h,22);
 assert.ok(b.nextLmt.mi>=16&&b.nextLmt.mi<=21,'寒露地方平時約 22:18，實際 '+b.nextLmt.s);
 assert.ok(mins(b.nextLmt)>22*60+10);
});

test('紐約 1990-05-10 23:30：日柱丙子、晚子時時柱庚子',()=>{
 const r=CAL.fromSolar(1990,5,10,23,30,-74.006);
 assert.equal(r.pillars[2],'丙子');
 assert.equal(r.pillars[3],'庚子');
 assert.notEqual(r.pillars[3],'戊子');
 assert.match(r.note,/晚子時/);
 assert.match(r.note,/東經 70° 以西日柱干支進一位（日期不動）/);
});

test('臺北 1990-05-10 23:30：0:00 換日，日柱乙亥、晚子時戊子',()=>{
 const r=CAL.fromSolar(1990,5,10,23,30,121.5654);
 assert.equal(r.pillars[2],'乙亥');
 assert.equal(r.pillars[3],'戊子');
 assert.equal(r.west,false);
 assert.doesNotMatch(r.note,/進一位/);
 assert.match(r.note,/晚子時/);
 const early=CAL.fromSolar(1990,5,10,0,30,121.5654);
 assert.equal(early.pillars[2],'乙亥');
 assert.equal(early.pillars[3],'丙子');
});

test('烏魯木齊 1990-02-04 09:00：立春後為庚午年戊寅月',()=>{
 const r=CAL.fromSolar(1990,2,4,9,0,87.62);
 assert.equal(r.pillars[0],'庚午');
 assert.equal(r.pillars[1],'戊寅');
 assert.equal(r.west,false);
 const b=parts(1990,2,4,9,0,87.62);
 assert.equal(b.prev.n,'立春');
 assert.ok(b.prev.J<b.J);
 assert.equal(b.prevLmt.y,1990);
 assert.equal(b.prevLmt.m,2);
 assert.equal(b.prevLmt.d,4);
 assert.equal(b.prevLmt.h,8);
 assert.ok(b.prevLmt.mi<=10,'立春地方平時約 08:04，實際 '+b.prevLmt.s);
 assert.ok(mins(b.prevLmt)<9*60);
});

test('紐約 1990-07-07 04:30：小暑之後月柱癸未',()=>{
 const r=CAL.fromSolar(1990,7,7,4,30,-74.006);
 assert.equal(r.pillars[1],'癸未');
 const b=parts(1990,7,7,4,30,-74.006);
 assert.equal(b.prev.n,'小暑');
 assert.ok(b.prev.J<b.J);
 assert.equal(b.prevLmt.d,7);
 assert.ok(mins(b.prevLmt)<4*60+30,'小暑地方平時應早於 04:30，實際 '+b.prevLmt.s);
});

test('東經 70° 整不進位，未滿 70° 才進日柱干支且日期不變',()=>{
 const at=CAL.fromSolar(1990,5,10,12,0,70);
 const west=CAL.fromSolar(1990,5,10,12,0,69.999);
 assert.equal(at.pillars[2],'乙亥');
 assert.equal(west.pillars[2],'丙子');
 assert.equal(at.pillars[0],west.pillars[0]);
 assert.equal(at.pillars[1],west.pillars[1]);
 const back=CAL.jdToParts(CAL.birthJd(1990,5,10,12,0,69.999),69.999);
 assert.equal(back.y,1990);
 assert.equal(back.m,5);
 assert.equal(back.d,10);
 assert.ok(Math.abs((back.h*60+back.mi)-(12*60))<=1);
});

test('出生地方平時與經度換算可往返，交節比較不改日期',()=>{
 const back=CAL.jdToParts(CAL.birthJd(2026,10,7,22,10,-122.68),-122.68);
 assert.equal(back.s,'2026/10/7 22:10');
 const shifted=CAL.fromSolar(2026,10,8,22,10,-122.68);
 assert.notEqual(shifted.pillars[1],'丁酉');
});

test('未給經度時以臺北為預設',()=>{
 assert.equal(pillars(1990,5,10,23,30),pillars(1990,5,10,23,30,121.5654));
 assert.equal(CAL.fromSolar(1990,5,10,23,30,null).lon,121.5654);
});
