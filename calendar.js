/* 曆法：公曆地方平時 → 四柱
   出生年月日時為地方平時，照輸入使用（不扣夏令，也不把經度時差加到出生時刻）。
   交節氣：birthUT = 地方平時 − 經度×4 分，再與世界時的節氣瞬間比較（等同節氣地方平時 = 節氣世界時 + 經度×4 分）。
   日柱於 0:00 換日。00:00–00:59 時干用當日日干；23:00–23:59 日柱仍為當日，時干用次日日干（五鼠遁）。
   經度 < 70：只將日柱干支進一位（日期不動），時干依進位後的日干重推。
*/
(function(root){
var GAN='甲乙丙丁戊己庚辛壬癸'.split(''),ZHI='子丑寅卯辰巳午未申酉戌亥'.split('');
var DEFAULT_LON=121.5654;
var JIE={285:'小寒',315:'立春',345:'驚蟄',15:'清明',45:'立夏',75:'芒種',105:'小暑',135:'立秋',165:'白露',195:'寒露',225:'立冬',255:'大雪'};
function jd(y,m,d,h){if(m<=2){y--;m+=12;}var A=Math.floor(y/100),B=2-A+Math.floor(A/4);return Math.floor(365.25*(y+4716))+Math.floor(30.6001*(m+1))+d+h/24+B-1524.5;}
function sunLon(J){var T=(J-2451545)/36525,L0=280.46646+36000.76983*T+0.0003032*T*T,M=(357.52911+35999.05029*T-0.0001537*T*T)*Math.PI/180;
 var C=(1.914602-0.004817*T-0.000014*T*T)*Math.sin(M)+(0.019993-0.000101*T)*Math.sin(2*M)+0.000289*Math.sin(3*M);
 var om=(125.04-1934.136*T)*Math.PI/180,l=L0+C-0.00569-0.00478*Math.sin(om);l%=360;if(l<0)l+=360;return l;}
/* 與舊站相同：視黃經取光行時約 69 秒後的位置，年月柱與大運交節共用此定義 */
function appLon(J){return sunLon(J+69/86400);}
function solveLon(J,target){for(var k=0;k<40;k++){var L=appLon(J),d=((target-L+540)%360)-180;J+=d/0.98564736;if(Math.abs(d)<1e-8)break;}return J;}
function normLon(lon){if(lon==null||lon==='')return DEFAULT_LON;lon=+lon;return isNaN(lon)?DEFAULT_LON:lon;}
/* 出生地方平時 → 世界時儒略日。經度東正西負，1° = 4 分。 */
function birthJd(y,m,d,hh,mm,lon){lon=normLon(lon);mm=+mm||0;hh=+hh||0;
 var ms=Date.UTC(y,m-1,d,hh,mm)-lon*4*60000,dt=new Date(ms);
 var H=dt.getUTCHours()+dt.getUTCMinutes()/60+dt.getUTCSeconds()/3600+dt.getUTCMilliseconds()/3.6e6;
 return jd(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate(),H);}
function jieAround(J){var L=appLon(J),k=Math.floor((((L-15)%360)+360)%360/30),prevT=(15+30*k)%360,nextT=(15+30*(k+1))%360;
 return {prev:{t:prevT,n:JIE[prevT],J:solveLon(J-(((L-prevT)%360+360)%360)/0.98564736,prevT)},next:{t:nextT,n:JIE[nextT],J:solveLon(J+(((nextT-L)%360+360)%360)/0.98564736,nextT)}};}
function jdToParts(J,lon){lon=normLon(lon);var ms=(J-2440587.5)*86400000+(lon/15)*3600000,dt=new Date(ms);
 var y=dt.getUTCFullYear(),m=dt.getUTCMonth()+1,d=dt.getUTCDate(),h=dt.getUTCHours(),mi=dt.getUTCMinutes();
 function p2(n){return (n<10?'0':'')+n;}
 return {y:y,m:m,d:d,h:h,mi:mi,s:y+'/'+m+'/'+d+' '+p2(h)+':'+p2(mi)};}
/* y,m,d,hh,mm 為地方平時；lon 為出生地經度（度） */
function fromSolar(y,m,d,hh,mm,lon){lon=normLon(lon);mm=+mm||0;hh=+hh||0;
 var J=birthJd(y,m,d,hh,mm,lon),L=appLon(J);
 var yy=y,mon=Math.floor((((L-315)%360)+360)%360/30);
 if(m<=2||(m===3&&d<10)){if(L<315&&L>=270)yy=y-1;else if(m<=1&&L>=240)yy=y-1;}
 var yi=((yy-4)%60+60)%60,ys=yi%10,yb=yi%12;
 var ms=((ys%5)*2+2+mon)%10,mb=(mon+2)%12;
 var dj=Math.floor(jd(y,m,d,12)+0.5),di=((dj+49)%60+60)%60;
 if(lon<70)di=(di+1)%60;
 var ds=di%10,db=di%12,hb=Math.floor((hh+1)/2)%12,stem=hh>=23?(ds+1)%10:ds,hs=((stem%5)*2+hb)%10;
 var note=[];
 if(hh>=23)note.push('晚子時（23:00–23:59），日柱仍為當日，時干依次日日干');
 else if(hh<1)note.push('早子時（00:00–00:59），日柱與時干皆用當日');
 if(lon<70)note.push('東經 70° 以西日柱干支進一位（日期不動）');
 return {pillars:[GAN[ys]+ZHI[yb],GAN[ms]+ZHI[mb],GAN[ds]+ZHI[db],GAN[hs]+ZHI[hb]],sunLon:L,note:note.join('；'),lon:lon,west:lon<70};}
root.CAL={fromSolar:fromSolar,jd:jd,sunLon:sunLon,birthJd:birthJd,jieAround:jieAround,jdToParts:jdToParts,GAN:GAN,ZHI:ZHI,DEFAULT_LON:DEFAULT_LON,JIE:JIE};})(this);
