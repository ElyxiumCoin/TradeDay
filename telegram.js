'use strict';

// DeviceStorage is scoped by Telegram to a bot, a user and a device.
// On older clients the ID only partitions local data. It is never proof of identity.
function connectTradeDay(host, timeoutMs = 5500) {
  const api = host.Telegram?.WebApp;
  const params = new URLSearchParams(host.location.hash.substring(1));
  const launched = !!(params.has('tgWebAppVersion') || params.has('tgWebAppData') ||
    (api && (api.initData || (api.platform && api.platform !== 'unknown'))));
  const tg = launched ? api : undefined;
  const can = version => Boolean(tg?.isVersionAtLeast?.(version));
  const device = can('9.0') && tg.DeviceStorage?.getItem && tg.DeviceStorage?.setItem ? tg.DeviceStorage : null;
  const user = tg?.initDataUnsafe?.user;
  const id = Number.isSafeInteger(user?.id) && user.id > 0 ? String(user.id) : '';
  const scope = 'tradeday-v2:' + host.location.pathname.replace(/index\.html$/, '') + ':' +
    (launched ? 'tg-' + id : 'browser');
  const deviceKey = 'tradeday_journal_v1';
  const browserKey = scope + ':journal';
  const prefsKey = scope + ':prefs';
  const label = String(user?.first_name || '').replace(/[\u0000-\u001F\u202A-\u202E\u2066-\u2069]/g, '').trim().slice(0,32);
  let previousBack, previousDirty;
  function safe(fn) {
    try { return fn(); } catch { return undefined; }
  }
  function deviceCall(method, ...args) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Нет ответа от Telegram. Перезапустите приложение и проверьте журнал.')), timeoutMs);
      try {
        device[method](...args, (error, value) => {
          clearTimeout(timer);
          if (error || (method === 'setItem' && value !== true)) {
            reject(Error('Хранилище Telegram недоступно. Проверьте свободное место и повторите попытку.'));
          } else resolve(value);
        });
      } catch (err) {
        clearTimeout(timer);
        reject(err);
      }
    });
  }
  function checkScope() {
    if (launched && (!tg || (!device && !id))) {
      throw Error('Откройте приложение через меню бота в обновлённом Telegram.');
    }
  }
  async function read() {
    checkScope();
    if (device) {
      const result = await deviceCall('getItem', deviceKey);
      if (result != null && typeof result !== 'string') throw Error('Не удалось прочитать данные Telegram.');
      return result || '';
    }
    return host.localStorage.getItem(browserKey) || '';
  }
  async function write(json, previous) {
    checkScope();
    if (await read() !== previous) {
      throw Error('Журнал изменился. Переоткройте приложение, чтобы увидеть последние записи.');
    }
    if (device) {
      if (new TextEncoder().encode(json).length > 5 * 1024 * 1024) {
        throw Error('Недостаточно места. Сохраните копию журнала и освободите место.');
      }
      await deviceCall('setItem', deviceKey, json);
    } else {
      try { host.localStorage.setItem(browserKey, json); }
      catch { throw Error('Не удалось сохранить данные. Проверьте место на устройстве.'); }
    }
  }
  function theme(light){
    const bg=light?'#f2f5f8':'#0b0d10';
    if(can('6.1'))safe(()=>tg.setBackgroundColor(bg));
    if(can('6.9'))safe(()=>tg.setHeaderColor(bg));
    if(can('7.10'))safe(()=>tg.setBottomBarColor(light?'#ffffff':'#14161a'));
  }
  function mount(onBack, onSettings, light=false) {
    if (!tg) return;
    host.document.documentElement.classList.add('telegram');
    if (can('6.1')) {
      safe(() => tg.BackButton.onClick(onBack));
    }
    theme(light);
    if (can('7.0')) {
      safe(() => tg.SettingsButton.onClick(onSettings));
      safe(() => tg.SettingsButton.show());
    }
    safe(() => tg.expand());
    safe(() => tg.ready());
  }
  function sync(back, dirty) {
    if (back !== previousBack && can('6.1')) {
      safe(() => back ? tg.BackButton.show() : tg.BackButton.hide());
      previousBack = back;
    }
    if (dirty !== previousDirty && can('6.2')) {
      safe(() => dirty ? tg.enableClosingConfirmation() : tg.disableClosingConfirmation());
      previousDirty = dirty;
    }
  }
  function haptic(kind) {
    if (can('6.1')) safe(() => kind === 'select' ?
      tg.HapticFeedback.selectionChanged() : tg.HapticFeedback.notificationOccurred(kind));
  }
  return {
    read, write, mount, theme, sync, haptic, label, launched, can,
    browserKey: device ? null : browserKey,
    device: !!device,
    prefs: () => safe(() => JSON.parse(host.localStorage.getItem(prefsKey))) || {},
    savePrefs: prefs => safe(() => host.localStorage.setItem(prefsKey,JSON.stringify(prefs))),
    keyboard: () => { if (can('9.1')) safe(() => tg.hideKeyboard()); },
    fullscreen: () => !!tg?.isFullscreen,
    toggleFullscreen: () => { if (can('8.0')) safe(() => tg.isFullscreen ? tg.exitFullscreen() : tg.requestFullscreen()); },
  };
}
if (typeof module === 'object') module.exports = connectTradeDay;
