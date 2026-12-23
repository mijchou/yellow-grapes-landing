'use strict';

// Local fixtures only. No remote merchant data, Storage tokens or Firestore writes.
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {collection,article,links}=require('./guides');
function demo(directory='') {
  const pages = new Map();
  const shops=['暮光酒室','Room No. 8','巷口選酒','日和餐桌','Le Jardin'].map((name,i)=>({id:'sample-'+i,name}));
  const images=shops.slice(0,3).map(({name},i)=>{
    const route='/guides/sample-'+i+'.jpg';
    const path=join(directory,(i+1)+'.jpg');
    if(directory && existsSync(path)) pages.set(route,readFileSync(path));
    else return null;
    return {name,url:route};
  }).filter(Boolean);
  const guides=['taipei-wine-bars','at-the-counter','weekend'].map((slug,i)=>({
    slug,month:'2026-0'+(5-i),shops,images,cover:images[i]?.url||'',focusX:50,focusY:50,
    zh:{
      title:['台北，留給一杯酒的午後','吧台邊的一人時光','週末的選酒散步'][i],
      intro:['從午後的第一杯到華燈初上，沿著大安的小巷散步。這五間各有性格的酒室，適合放慢腳步，聽店主說說杯裡的故事。','坐上吧台，從一杯單杯酒開始，認識今晚的風味。','找一瓶帶回餐桌的酒，也找一條沒走過的小路。'][i],
      author:'黃葡萄編輯室',type:'編輯精選',area:'台北',tags:['自然酒','單杯酒','大安區'],
      body:'## 從窗邊的位子開始\n\n午後三點，光線剛好越過巷子，照進窗邊的兩張小桌。這時候開一瓶微涼的白酒，配上一小盤醃漬蔬菜，最能喝出季節的變化。\n\n## 入夜的街角\n\n再往前走兩條街，吧台上已經排好今天的單杯酒。說說喜歡的味道，讓店主幫忙選一杯。'
    },
    en:{title:['An afternoon of wine in Taipei','A seat at the bar','Weekend bottle shops'][i],
      intro:['Five stops along the lanes of Da’an, from the first glass of the afternoon until the streetlights come on.','A quiet counter, a glass of wine and a chance to meet the person pouring it.','Find a bottle for the dinner table and take a new route home.'][i],
      author:'Yellow Grapes',type:'Editors’ picks',area:'Taipei',tags:['Natural wine','By the glass','Da’an'],
      body:'## A window seat\n\nBy three the sunlight reaches two small tables by the window. Ask what’s open and start with something chilled.\n\n## After dusk\n\nTwo streets over, the bottles for the evening are lined up on the bar.'},
  }));
  pages.set('/guides/',collection(guides));
  for(const g of guides) pages.set('/guides/'+g.slug+'/',article(g,guides,{linkHost:links,mapEnabled:true}));
  pages.set('/guides/mobile-preview/',`<!doctype html><meta charset="utf-8"><title>Mobile preview</title>
    <style>body{background:#ddd;display:flex;justify-content:center;gap:24px}iframe{border:0;width:390px;height:844px}</style>
    <iframe title="Collection" src="/guides/"></iframe><iframe title="Article" src="/guides/taipei-wine-bars/"></iframe>`);
  return pages;
}
module.exports={demo};
