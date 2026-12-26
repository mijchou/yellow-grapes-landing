'use strict';

const { DateTime } = require('luxon');
const { projectMerchant } = require('../lib/model');
const sharp = require('sharp');

const bucket = 'yellow-grapes-dev-media';

// Fictional posters exercise different aspect ratios without production photos.
function poster(path) {
  const variant = path.includes('sample-5/') ? Number(path.at(-5)) % 3 :
    path.endsWith('_0.jpg') ? 0 : path.includes('sample-1/') ? 1 : 2;
  const [paper,ink,fill,title,subtitle] = [
    ['#792b39','#f9eacd','#be6770','Bourgogne','PINOT NOIR   /   CHARDONNAY'],
    ['#e7ebc2','#264638','#99b17a','Vin Nature','A TASTING OF NATURAL WINES'],
    ['#f4d399','#532b32','#cb6943','Champagne','BLANC DE BLANCS'],
  ][variant];
  const height = variant===2 ? 1000 : 720;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${height}" viewBox="0 0 960 720">
    <rect y="-200" width="960" height="1200" fill="${paper}"/>
    <g text-anchor="middle" fill="${ink}" font-family="Georgia,serif">
      <text x="480" y="76" font-size="20" letter-spacing="6">YELLOW GRAPES · SAMPLE</text>
      <circle cx="480" cy="275" r="136" fill="${fill}"/>
      <g stroke="${ink}" stroke-width="6" fill="none">
        <path d="M390 155 C361 245 352 312 480 335 C608 312 599 245 570 155 Z M480 335 V418 M410 418 H550"/>
        <path d="M380 252 Q439 225 480 252 T580 252"/>
      </g>
      <text x="480" y="568" font-size="118" font-style="italic">${title}</text>
      <text x="480" y="654" font-size="21" letter-spacing="5">${subtitle}</text>
    </g>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg().toBuffer();
}
function photo(host,id,index) {
  const file = 'merchants/'+host+'/events/'+id+'_web_12345_'+index+'.jpg';
  return {url:'https://firebasestorage.googleapis.com/v0/b/'+bucket+'/o/'+encodeURIComponent(file)+'?alt=media&token=FAKE_TOKEN'};
}

function samples(now=Date.now()) {
  const rows = [
    ['臺北市','午後酒室','Bourgogne · 勃根地的風土','品酒會',1600],
    ['臺中市','山丘餐桌','初探自然酒','葡萄酒課程',900],
    ['高雄市','港邊小館','南法海岸餐酒夜','餐酒會',2200],
    ['臺北市','白露酒舖','盲飲之夜 Blind Tasting','盲飲',null],
    ['臺南市','漫步酒坊','小農香檳的三種表情','品酒會',1200],
    ['臺中市','山丘餐桌','Meet the Winemaker','酒莊見面會',0],
    ['臺北市','午後酒室','夏夜白酒選集','品酒會',1450],
  ];
  const merchants = new Map();
  const published = [];
  const today = DateTime.fromMillis(now,{zone:'Asia/Taipei'}).startOf('day');
  rows.forEach(([city,title,event_name,event_tag,admission_fee],i)=>{
    const id = 'sample-'+i;
    const day = today.plus({days:i===6?-1:1+2*i});
    const host = {title,status:'active',show_on_map:true,priority:1,city,address:city+'示範路 15 號',
      owner_uid:'PRIVATE_OWNER',events:[{
        id:'tasting',event_local_date:day.toISODate(),event_name,event_tag,admission_fee,
        event_start_time:i===3?'22:00':'19:00',event_end_time:i===3?'01:00':'21:00',
        event_description:'這是示範活動，僅供網站預覽。\n\n一起品嚐來自不同產區的葡萄酒，從香氣、酸度到口感，認識每款酒的特色。\n\nSample listing for website testing only.',
        event_url:'https://example.com/registration',
        photos:i===0?[photo(id,'tasting',0),photo(id,'tasting',1)]:[1,4].includes(i)?[photo(id,'tasting',1)]:[],
      }]};
    // Exercise a gallery taller than the viewport alongside a long programme.
    if (i===5) {
      host.events[0].photos = Array.from({length:7},(_,n)=>photo(id,'tasting',n));
      for (let n=1; n<=12; n++) {
        host.events[0].event_description += `\n\n第 ${n} 款酒 · Tasting notes\n從葡萄園的土壤、氣候到釀造方式，跟著釀酒師認識這款酒的香氣與風味。`;
      }
    }
    const entry = projectMerchant(id,host,bucket);
    merchants.set(id,entry);
    if (i===6) published.push(entry.events[0].key);
  });
  return { merchants,previous:{published},now,noindex:true,load:poster };
}
module.exports = { samples,photo,bucket };
