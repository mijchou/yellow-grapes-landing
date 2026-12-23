'use strict';

const { createHash } = require('node:crypto');
const { DateTime, IANAZone } = require('luxon');

const cities = [
  ['臺北市','Taipei'], ['新北市','New Taipei'], ['基隆市','Keelung'], ['桃園市','Taoyuan'],
  ['新竹市','Hsinchu City'], ['新竹縣','Hsinchu County'], ['苗栗縣','Miaoli'], ['臺中市','Taichung'],
  ['彰化縣','Changhua'], ['南投縣','Nantou'], ['雲林縣','Yunlin'], ['嘉義市','Chiayi City'],
  ['嘉義縣','Chiayi County'], ['臺南市','Tainan'], ['高雄市','Kaohsiung'], ['屏東縣','Pingtung'],
  ['宜蘭縣','Yilan'], ['花蓮縣','Hualien'], ['臺東縣','Taitung'], ['澎湖縣','Penghu'],
  ['金門縣','Kinmen'], ['連江縣','Lienchiang'],
].map(([zh,en]) => ({ zh, en, slug: en.toLowerCase().replaceAll(' ', '-') }));

const clean = value => typeof value === 'string' ? value.trim() : '';
const validId = id => id && id !== '.' && id !== '..' && !/[/\\\x00-\x1f]/.test(id) &&
  !/^__.*__$/.test(id) && Buffer.byteLength(id) <= 1500;
const keyFor = (host, event) => createHash('sha256').update(JSON.stringify([host,event])).digest('hex').slice(0,24);
const visible = row => row.is_visible === true || row.is_visible == null;

function cityIn(text) {
  const value = text.replaceAll('台','臺');
  return cities.find(c => value.includes(c.zh) || value.toLowerCase() === c.en.toLowerCase())?.slug || '';
}

function external(value) {
  const input = clean(value);
  if (!input || /[\x00-\x20\\]/.test(input)) return '';
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(input) ? input : 'https://' + input);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        !url.hostname.includes('.') || url.hostname.endsWith('.googleapis.com') ||
        url.hostname.endsWith('.firebasestorage.app')) return '';
    return url.href;
  } catch { return ''; }
}

function clock(text) {
  if (!/^\d{1,2}:\d{1,2}$/.test(text)) return '';
  const [h,m] = text.split(':').map(Number);
  return h < 24 && m < 60 ? [h,m].map(n => String(n).padStart(2,'0')).join(':') : '';
}

function times(row, host) {
  const zone = [clean(row.event_time_zone),clean(host.time_zone)].find(z => IANAZone.isValidZone(z)) ||
    ((clean(host.country_code) || 'TW').toUpperCase() === 'TW' ? 'Asia/Taipei' : '');
  if (!zone) return null;
  const date = clean(row.event_local_date);
  let day = /^\d{4}-\d{2}-\d{2}$/.test(date) && DateTime.fromISO(date,{zone});
  if (!day?.isValid) {
    const stamp = row.event_date ?? row.date;
    if (!stamp?.toMillis) return null;
    day = DateTime.fromMillis(stamp.toMillis(),{zone}).startOf('day');
    if (!day.isValid) return null;
  }
  const [a,b] = clean(row.event_time ?? row.time).split(/\s*-\s*/);
  const start = clock(clean(row.event_start_time) || a);
  const end = clock(clean(row.event_end_time) || b || '');
  const overnight = !!(start && end && end < start);
  const endDay = !end || overnight ? day.plus({ days:1 }) : day;
  const at = (d,t) => DateTime.fromISO(d.toISODate()+'T'+t, {zone});
  const begins = start ? at(day,start) : day;
  const until = end ? at(endDay,end) : endDay;
  if (!begins.isValid || !until.isValid) return null;
  return {
    date:day.toISODate(), zone, start, end, overnight, startMs:begins.toMillis(), endMs:until.toMillis(),
    startISO:start ? begins.toISO({suppressMilliseconds:true}) : day.toISODate(),
    endISO:end ? until.toISO({suppressMilliseconds:true}) : '',
    lastDate:until.minus(1).toISODate(),
  };
}

// Only a public, owner-scoped crop can become a web image. Drop the download
// token here. Storage reads use the configured bucket, never a user URL.
function photoPath(value, bucket, host, id) {
  try {
    const url = new URL(value);
    const prefix = '/v0/b/' + bucket + '/o/';
    if (url.origin !== 'https://firebasestorage.googleapis.com' || !url.pathname.startsWith(prefix)) return '';
    const path = decodeURIComponent(url.pathname.slice(prefix.length));
    const folder = 'merchants/' + host + '/events/';
    if (!path.startsWith(folder)) return '';
    const file = path.slice(folder.length);
    if (/_source[_.]/i.test(file) || file.includes('/') || file.includes('\\')) return '';
    // The mobile submission queue stores published crops under the job ID.
    // Its separate editing original has "_source_photo_" in the filename.
    if (/^[a-zA-Z0-9]{20}_photo_[0-6]\.jpg$/.test(file)) return path;
    const expected = id + '_';
    return file.startsWith(expected) && /^[a-z0-9_-]+\.(jpe?g|png|webp)$/i.test(file.slice(expected.length)) ? path : '';
  } catch { return ''; }
}

function admission(row, host) {
  const text = clean(row.admission_text);
  const raw = row.admission_fee;
  const fee = typeof raw === 'number' ? raw : clean(raw) ? Number(raw) : NaN;
  const code = (clean(row.admission_currency) || clean(host.currency) || 'TWD').toUpperCase();
  return {
    admission:text, fee:!text && Number.isFinite(fee) && fee >= 0 ? fee : null,
    currency:/^[A-Z]{3}$/.test(code) ? code : '',
  };
}

// This is the private working set. Never serialize a source document into a public file.
function projectMerchant(id, host, bucket) {
  if (!validId(id) || host?.status !== 'active' || !(Number.isInteger(host.priority) && host.priority > 0) ||
      host.show_on_map !== true) return null;
  const privatePlace = host.winery_no_public_location || host.glassware_no_public_location ||
    host.education_no_public_location || host.visit_policy === 'no_visit';
  const address = privatePlace ? '' : clean(host.address_display) || clean(host.address);
  const city = privatePlace ? '' : cityIn(clean(host.city)) || cityIn(address);
  const result = { id, name:clean(host.title), privatePlace:!!privatePlace, address, city, events:[], issues:[] };
  const rows = Array.isArray(host.events) && host.events.length ? host.events.filter(Boolean) :
    host.event_name ? [{event_name:host.event_name,event_date:host.event_date}] : [];
  const ids = rows.map(row => clean(row.id));
  for (const row of rows) {
    const title = clean(row.event_name ?? row.name);
    if (!visible(row) || !title) continue;
    const timing = times(row,host);
    if (!timing) { result.issues.push('missing date or time zone'); continue; }
    const eventId = clean(row.id);
    if (!validId(eventId) || ids.indexOf(eventId) !== ids.lastIndexOf(eventId)) {
      result.issues.push(eventId ? 'duplicate or invalid ID' : 'missing ID');
      continue;
    }
    const photos = 'photos' in Object(row) ?
      (Array.isArray(row.photos) ? row.photos.map(p => p?.url) : []) : [row.cover_photo_url];
    const files = photos.filter(Boolean).slice(0,7).map(p => photoPath(p,bucket,id,eventId));
    if (files.includes('')) result.issues.push('unrecognized photo');
    result.events.push({
      key:keyFor(id,eventId), eventId, title, tag:clean(row.event_tag), ...timing, ...admission(row,host),
      description:clean(row.event_description ?? row.description).replace(/\r\n?/g,'\n'),
      url:external(row.event_url ?? row.url), files:files.filter(Boolean),
      offsite:row.is_offsite === true, linked:clean(row.venue_merchant_id),
      place:clean(row.venue_name), location:clean(row.venue_address) || clean(row.event_location ?? row.location),
    });
  }
  return result;
}

function attachDetails(event, credits, format) {
  const partners = Array.isArray(credits?.partners) ? credits.partners : [];
  event.partners = partners.filter(p=>clean(p?.venue_name)).map(p=>({
    name:clean(p.venue_name), role:clean(p.role), url:p.venue_merchant_id ? '' : external(p.external_url),
  }));
  const hash = createHash('sha256').update(event.description).digest('hex');
  if (format?.version === 1 && format.text_sha256 === hash &&
      typeof format.styles_json === 'string' && format.styles_json.length <= 65536) {
    try {
      const styles = JSON.parse(format.styles_json);
      if (Array.isArray(styles)) event.styles = styles;
    } catch { /* Always retain the readable plain description. */ }
  }
}

function catalogue(merchants, published, now) {
  const all = [];
  for (const host of merchants.values()) {
    for (const source of host.events) {
      const { offsite,linked,place,location,...e } = source;
      const ended = e.endMs <= now;
      if (ended && !published.has(e.key)) continue;
      const away = offsite && linked !== host.id;
      const venue = away ? merchants.get(linked) : host;
      const hidden = venue?.privatePlace || (away && linked && !venue);
      const address = hidden ? '' : (away && location) || venue?.address || location;
      const name = away ? place || venue?.name || '' : host.name;
      all.push({ ...e, ended, host:host.name, hostId:host.id, venue:name, address,
        city:hidden ? '' : venue?.city || cityIn(address), path:'/event/'+e.key+'/' });
    }
  }
  return all.sort((a,b) => a.startMs-b.startMs || a.key.localeCompare(b.key));
}

module.exports = { projectMerchant, catalogue, cities, photoPath, times, external, keyFor, attachDetails };
