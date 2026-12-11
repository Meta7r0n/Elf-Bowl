/* Original in-universe advertising. No real advertisers, links or tracking.
   One catalogue drives the lobby, painted signs and flying banners. */
(() => {
  'use strict';
  const sponsors = [
    {name:'Spare Necessities',banner:'SPARE NECESSITIES',short:'PARTS & REPAIRS',tagline:'Putting the spare in spare parts.',badge:'SN',accent:'#d9b36f',level:0},
    {name:'Yule Be Sorry Towing',banner:'YULE BE SORRY',short:'24-HO-HO TOWING',tagline:'We rescue sleighs. Your gutterball is on you.',badge:'YS',accent:'#cc806b',level:0},
    {name:'Jingle Bell Bearings',banner:'JINGLE BEARINGS',short:'RING WHILE YOU ROLL',tagline:'Precision parts for a less squeaky Christmas.',badge:'JB',accent:'#9ebcaf',level:0},
    {name:'Elf & Safety',banner:'ELF & SAFETY',short:'MOSTLY OSHA-NOT',tagline:"Days without a workshop incident: don't ask.",badge:'ES',accent:'#ebc87e',level:0},
    {name:'Sleigh What?! Radio',banner:'SLEIGH WHAT?!',short:'97.5 NORTH POLE FM',tagline:'All the holiday hits, none of the union meetings.',badge:'FM',accent:'#abc4d3',level:0},
    {name:'Deer-Livery Express',banner:'DEER-LIVERY',short:'SAME-NIGHT DELIVERY',tagline:'Eight reindeer, one questionable deadline.',badge:'DX',accent:'#c48a6f',level:0},
    {name:'Silent Nite Antacid',banner:'SILENT NITE ANTACID',short:'PEACE ON EARTH*',tagline:'*Not guaranteed in the elf break room.',badge:'NA',accent:'#b5c8a0',level:0},
    {name:'Gutter Butter',banner:'GUTTER BUTTER',short:'SLIPPERY WHEN SPREAD',tagline:'For rolls that go straight into the gutter.',badge:'GB',accent:'#e4be65',level:0},
    {name:"Kringle’s Bun Warmers",banner:'BUN WARMERS',short:'SAVE YOUR FROSTY BUNS',tagline:'Keep your cheeks cozy through the graveyard shift.',badge:'BW',accent:'#d68c83',level:1},
    {name:'Bells & Balls Polish',banner:'BELLS & BALLS',short:'POLISH YOUR BALLS',tagline:'Make your bowling balls shine. The rest is up to you.',badge:'BB',accent:'#d9b36f',level:1},
    {name:'Snow Job Cleaners',banner:'SNOW JOB CLEANERS',short:'WE CLEAN UP YOUR MESS',tagline:'Even the naughty list deserves a clean slate.',badge:'SJ',accent:'#9ebcaf',level:1},
    {name:'Dingle Bells Wipes',banner:'DINGLE BELLS WIPES',short:'WIPE OUT THE SHIFT',tagline:'For when the workshop really turns to crap.',badge:'DB',accent:'#c48c74',level:2},
    {name:'Kick-Ass Kick Plates',banner:'KICK-ASS PLATES',short:'BOOTS NOT INCLUDED',tagline:'Built for the elf who has had enough of this shift.',badge:'KA',accent:'#e6be78',level:2},
  ].map(Object.freeze);
  Object.freeze(sponsors);
  const levels=Object.freeze({tame:0,classic:1,uncensored:2});
  const allowed=(ad,mode)=>!!ad&&ad.level<=(levels[mode]??1);
  const available=mode=>sponsors.filter(ad=>allowed(ad,mode));
  const at=(index,mode)=>{const pool=available(mode);return pool[((index%pool.length)+pool.length)%pool.length];};
  window.NorthPoleLodge=Object.freeze({sponsors,allowed,available,at});
})();
