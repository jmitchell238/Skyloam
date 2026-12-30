// ---------------------------------------------------------------- only on the website: hub link, offline copy, lasting saves
const HUB = 'https://jmitchell238.github.io/arcade-hub/', SITE_VERSION = '/*VERSION*/';
function cameFromHub(ref, search, stored) { return stored === '1' || new URLSearchParams(search).get('from') === 'hub' || /^https:\/\/jmitchell238\.github\.io\/arcade-hub\//.test(ref); }
const FROM_HUB = (() => { const K = 'skyloam:from-hub'; let s = null; try { s = sessionStorage.getItem(K); } catch (e) { } const y = cameFromHub(document.referrer, location.search, s); try { if (y) sessionStorage.setItem(K, '1'); } catch (e) { } return y; })();
{
  const title = UI.s_title, pause = UI.s_pause, act = UI.act, hub = '<button class="btn" data-a="hub">Save and go back to Arcade Hub</button>';
  UI.s_title = function () { const h = title.call(this).replace('<claude-share></claude-share>', 'v' + SITE_VERSION); return FROM_HUB ? '<button id="hub" data-a="hub">&lsaquo; Arcade Hub</button>' + h : h; };
  UI.s_pause = function () { const h = pause.call(this); return FROM_HUB ? h.replace('</div><p class="hint">', () => hub + '</div><p class="hint">') : h; };
  UI.act = async function (a) {
    if (a === 'hub') { try { if (G.state === 'play') await save(); } catch (e) { } location.href = HUB; return; }
    if (a === 'create' && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });   // asks the browser not to clear worlds when space runs low
    return act.call(this, a);
  };
}
// If the game cannot start (no WebGL 2), nobody is left stuck on that screen: the installed hub has no browser back button.
if (FROM_HUB) new MutationObserver((m, o) => { o.disconnect(); $('#load div').insertAdjacentHTML('beforeend', `<a class="btn main c" href="${HUB}">Back to Arcade Hub</a>`); }).observe($('#load i'), { attributes: true, attributeFilter: ['hidden'] });
if ('serviceWorker' in navigator && isSecureContext) addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline copy unavailable', e)); });
