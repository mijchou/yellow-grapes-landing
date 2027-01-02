'use strict';

const { request, releaseVersion } = require('../shared/scripts/hosting-release');

function target(project) {
  if (!['yellow-grapes-dev','yellow-grapes-prod'].includes(project)) throw new Error('Unexpected project');
  const dev = project === 'yellow-grapes-dev';
  const site = dev ? 'yellow-grapes-events-dev' : 'yellow-grapes-events-prod';
  return { project, site, bucket:project+'-media', noindex:dev,
    origin:dev ? 'https://'+site+'.web.app' : 'https://events.grapes.com.tw' };
}

const config = {
  headers:[{glob:'**',headers:{
    'Cache-Control':'public, max-age=30, must-revalidate',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'strict-origin-when-cross-origin',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  }}],
};

function release(project, bundle, checkCurrent, send=request) {
  return releaseVersion({...target(project), config}, bundle, checkCurrent, send);
}

module.exports = { target, release, request };
