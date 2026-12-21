/**
 * @jest-environment jsdom
 */
/* eslint-disable no-undef */
/* eslint-disable global-require */
/* eslint-disable compat/compat */
/* eslint-disable no-underscore-dangle */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { delay } from '../helpers/waitfor.js';

describe('getLocale', () => {
  const source = readFileSync(resolve(__dirname, '../../dc-shared/scripts/scripts.js'), 'utf8');
  const start = source.indexOf('const getLocale =');
  const end = source.indexOf('\nconst getBrowserData', start);
  const getLocale = runInNewContext(`${source.slice(start, end)}\ngetLocale;`);

  it.each([
    ['/acrobat', { ietf: 'en-US', prefix: '', region: 'us' }],
    ['/ca/acrobat', { ietf: 'en-US', prefix: '', region: 'us' }],
    ['/fr/acrobat', { ietf: 'fr-FR', prefix: '/fr', region: 'fr' }],
    ['/langstore/ar/acrobat', { ietf: 'en-US', prefix: '/langstore/ar', dir: 'rtl' }],
  ])('resolves %s without mutating shared locales', (pathname, expected) => {
    const locales = {
      '': { ietf: 'en-US' },
      ca: { ietf: 'en-US' },
      fr: { ietf: 'fr-FR' },
      ar: { ietf: 'ar-AE', dir: 'rtl' },
      langstore: { ietf: 'en-US' },
    };
    const original = JSON.parse(JSON.stringify(locales));

    expect(getLocale(locales, pathname)).toEqual(expected);
    expect(locales).toEqual(original);
    expect(getLocale(locales, '/langstore/fr/acrobat')).toEqual({ ietf: 'en-US', prefix: '/langstore/fr' });
    expect(locales).toEqual(original);
  });
});

const [setConfig, getConfig] = (() => {
  let config = {};
  return [
    (conf) => {
      config = { ...conf };
      return config;
    },
    () => config,
  ];
})();

const mockSetConfig = jest.fn().mockImplementation(setConfig);

describe.skip('Test scripts', () => {
  beforeAll(() => {
    const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36';
    Object.defineProperty(window.navigator, 'userAgent', {
      value: userAgent,
      configurable: true,
    });
    jest.mock('/dc-shared/libs/utils/utils.js', () => ({
      loadArea: jest.fn(),
      loadScript: jest.fn(),
      loadLana: jest.fn(),
      getLocale: jest.fn().mockImplementation(() => ({ ietf: 'en-US' })),
      setConfig: mockSetConfig,
      getMetadata: jest.fn().mockReturnValue('123'),
      loadIms: jest.fn().mockImplementation(() => Promise.resolve()),
    }));
    jest.mock(
      'https://main--milo--adobecom.hlx.page/libs/utils/utils.js',
      () => ({
        loadArea: jest.fn(),
        loadScript: jest.fn(),
        loadLana: jest.fn(),
        getLocale: jest.fn().mockImplementation(() => ({ ietf: 'en-US' })),
        setConfig: mockSetConfig,
        getMetadata: jest.fn().mockReturnValue('123'),
        loadIms: jest.fn().mockImplementation(() => Promise.resolve()),
      }),
    );
    jest.mock('/libs/utils/utils.js', () => ({
      loadArea: jest.fn(),
      loadScript: jest.fn(),
      loadLana: jest.fn(),
      getLocale: jest.fn().mockImplementation(() => ({ ietf: 'en-US' })),
      setConfig: mockSetConfig,
      getMetadata: jest.fn().mockReturnValue('123'),
      loadIms: jest.fn().mockImplementation(() => Promise.resolve()),
    }));
    window.adobeIMS = {
      initialized: true,
      isSignedInUser: jest.fn().mockReturnValue(false),
    };
    window.browser = {
      name: 'Chrome',
      isMobile: false,
    };
    window._satellite = { track: jest.fn() };
    window.dc_hosted = { getUserLimits: jest.fn().mockImplementation(async () => ({})) };
    window.fetch = jest.fn().mockImplementation(async () => ({ status: 404 }));
  });

  beforeEach(() => {
    jest.resetModules();
    document.head.innerHTML = '<meta name="promotion" content="abc"/><meta name="dc-widget-version" content="123"/>';
    document.body.innerHTML = '<header><main><div class="dc-converter-widget"><div><div>pdf-to-image</div></div></div></main></header>';
  });

  describe('Test prod', () => {
    it('uses prod milolibs', async () => {
      delete window.location;
      window.location = new URL(
        'https://www.adobe.com/acrobat/online/ppt-to-pdf',
      );
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('/libs');
    });
  });

  describe('Test prod with milolibs', () => {
    it('uses prod libs, milolibs ignored', async () => {
      delete window.location;
      window.location = new URL(
        'https://www.adobe.com/acrobate/online/ppt-to-pdf?milolibs=main--milo--tsayadobe',
      );
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('/libs');
    });
  });

  describe('Test stage', () => {
    it('uses stage milolibs', async () => {
      delete window.location;
      window.location = new URL('https://www.stage.adobe.com/acrobat/online/ppt-to-pdf');
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('https://milo.stage.adobe.com/libs');
    });
  });

  describe('Test stage hostname with local branch', () => {
    it('uses localhost milolibs', async () => {
      delete window.location;
      window.location = new URL('https://www.stage.adobe.com/acrobat/online/ppt-to-pdf?milolibs=local');
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('http://localhost:6456/libs');
    });
  });

  describe('Test live hostname with main branch', () => {
    it('uses hlx live libs', async () => {
      delete window.location;
      window.location = new URL('https://main--dc--adobecom.aem.live/acrobat/online/word-to-pdf');
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('https://main--milo--adobecom.aem.live/libs');
    });
  });

  describe('Test live hostname with milo branch', () => {
    it('uses branch hlx live libs', async () => {
      delete window.location;
      window.location = new URL('https://main--dc--adobecom.aem.live/acrobat/online/word-to-pdf?milolibs=main--milo--tsayadobe');
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('https://main--milo--tsayadobe.aem.live/libs');
    });
  });

  describe('Test page hostname with main branch', () => {
    it('uses hlx page libs', async () => {
      delete window.location;
      window.location = new URL('https://main--dc--adobecom.hlx.page/acrobat/online/word-to-pdf');
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('https://main--milo--adobecom.hlx.page/libs');
    });
  });

  describe('Test page hostname with milo branch', () => {
    it('uses branch hlx page libs', async () => {
      delete window.location;
      window.location = new URL('https://main--dc--adobecom.hlx.page/acrobat/online/word-to-pdf?milolibs=main--milo--tsayadobe');
      await require('../../dc-shared/scripts/scripts.js');
      await delay(100);
      const config = await getConfig();
      expect(config.miloLibs).toEqual('https://main--milo--tsayadobe.hlx.page/libs');
    });
  });
});
