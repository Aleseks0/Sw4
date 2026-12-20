import assert from 'node:assert/strict';
import {parsePayslipPhotoText as parse} from '../app/src/main/assets/src/payslip-photo.js';
import {calculate,DEFAULT_SETTINGS,nightMonthHours} from '../app/src/main/assets/src/model.js';
for(const [month,period,avg,sick,worked,vac,ot25,ot50,paid,otPay,premium,night,weekend,holiday,vacPay,bonus,gross,health,social,tax,net,savings] of [
 ['Leden','01',329.72,2000.63,168,8,0,0,27587,0,0,330,907,1979,2638,0,57806,2557,4034,5965,45250,44450],
 ['Srpen','08',296.24,2030.39,88,80,4.5,11,16506,2909,1964,0,889,0,23700,10000,75596,3357,5297,8620,58322,57522],
 ['Listopad','11',312.12,2249.24,153,0,2.5,22,28697,4596,3630,0,5189,0,0,7000,79590,3537,5580,9220,61253,60453]
]){
 const dec=n=>n?n.toFixed(2).replace('.',','):'';
 const parsed=parse(`${month} 2026 Tarif.stup.:10
Prům.dov.: ${dec(avg)} Prům.nem.:${dec(sick)}
HODINY |Plat. tarif : ${paid}
odpracované : ${dec(worked)} |__za přesčas: ${otPay||''} |ČIS.PŘÍJ : ${net}
přesčas 25% : ${dec(ot25)} |Přís.byd+dop: 10000
přesčas 50% : ${dec(ot50)}
dovolená : ${dec(vac)}
nepl.volno : |přesčas : ${premium||''}
náhrady : ${vac?'':'15,00'} |noční : ${night||''} |HRU.PŘÍJ : ${gross}
|so+ne : ${weekend} |ZDRAV.POJ. : ${health}
DNY.......: |svátek : ${holiday||''} |SOC.POJ : ${social}
Penz.připoj.:800
odpracované : 19,12
dovolená : |ODMĚNY : ${bonus||''}
nemoc : |DOVOLENÁ : ${vacPay||''} |SPOŘENÍ : ${savings}
absence : |NÁHRADY : ${vac?'':4683}
náhrady : 1,88 |Daň sražená : ${tax}`);
 assert.equal(parsed.period,'2026-'+period);
 assert.deepEqual(parsed.warnings,[]);
 for(const [key,n] of Object.entries({averageHourly:avg,sicknessAverage:sick,regularWorked:worked,vacation:vac,ot25,ot50,paidTariff:paid,overtimeWages:otPay,overtimePremium:premium,nightPremium:night,weekendPremium:weekend,holidayPremium:holiday,vacationPay:vacPay,bonus,gross,health,social,tax,net,savings,otherHours:vac?0:15,otherPay:vac?0:4683})) assert.equal(parsed.values[key]??0,n,month+' '+key);
 const shifts=[{type:'daily',date:parsed.period+'-02',length:8,overtime:ot25,overtimeRate:25,extraOvertime:ot50,extraOvertimeRate:50}];
 assert.equal(calculate(shifts,DEFAULT_SETTINGS,parsed.period,{averageHourly:avg,mpPrague:true}).overtimePremium,premium);
 // Synthetic shifts reproduce the premium hours without copying employee data.
 const days = {'01':[3],'08':[1,2],'11':[1,7,8,14,15,21,22]}[period];
 const weekendHours = {'01':[11],'08':[6,6],'11':[11,11,11,11,11,11,0.5]}[period];
 const roster=days.map((day,i)=>({type:'daily',date:parsed.period+'-'+String(day).padStart(2,'0'),start:'06:30',length:weekendHours[i]}));
 if (period==='01') roster.push({type:'night',date:'2025-12-31',length:11,start:'18:30'});
 if (ot25) roster.push({...shifts[0],date:parsed.period+'-04',start:'06:30',length:4,overtime:ot25,extraOvertime:0});
 // Use weekday day shifts to isolate pay for additional hours.
 let left=ot50;
 for(const d of [5,6,9,10,11,12,13,16,17,18,19,20]){
   if(!left) break;
   const date=parsed.period+'-'+String(d).padStart(2,'0');
   if([0,6].includes(new Date(date).getDay())||date==='2026-11-17') continue;
   roster.push({type:'daily',date,length:Math.min(8,left),start:'07:00',wholeOvertime:true,overtimeRate:50});
   left-=Math.min(8,left);
 }
 roster.push({type:vac?'vacation':'doctor',date:parsed.period+'-23',length:vac||15});
 const c=calculate(roster,{...DEFAULT_SETTINGS,tariffAuto:false,tariff:period==='01'?28900:31510,personal:6500,risk:7500,allowances:[{amount:10000},{amount:1000,taxed:false}]},parsed.period,{averageHourly:avg,mpPrague:true,bonus});
 console.log(month,c.gross,c.net,c.personalPay,c.riskPay,c.weekendPremium,c.nightPremium,c.overtimeWages,c.base-c.baseReduction);
 // A single 15 h replacement rounds to 4682, one crown below the slip.
 const delta=vac?0:1;
 for(const [k,n] of Object.entries({gross:gross-delta,net:net-delta,tax,health,social})) assert.equal(c[k],n,month+' '+k);
}
const s={type:'night',date:'2025-12-31',length:11,start:'18:30',end:'07:00'};
assert.equal(nightMonthHours(s,'2025-12').hours,5);
assert.equal(nightMonthHours(s,'2026-01').hours,6);
const jan=calculate([s],DEFAULT_SETTINGS,'2026-01',{mpPrague:true,averageHourly:329.72});
assert.equal(jan.nightPremium,330);
assert.equal(jan.holidayPremium,1979);
