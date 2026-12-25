import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { offlineFiles, offlineWorker, webManifest } from '../src/app/offlineBuild';

// M162 (Own window, PHASE_DESKTOP2_SPEC section 11): the service worker's text, run against a
// made-up browser: a map of caches and a `fetch` that can be cut off.
const SITE = 'https://example.org';
const ROOT = `${SITE}/sail/`;
const ENTRY = 'assets/index-NEW.js';

function browser(scope = ROOT) {
  const caches = new Map<string, Map<string, Response>>();
  const net = {
    page: `<script src="/sail/${ENTRY}">`,
    up: true,
    slow: false,
    asked: [] as string[],
  };
  const fetchNow = async (what: string | { url: string }): Promise<Response> => {
    const url = typeof what === 'string' ? what : what.url;
    net.asked.push(url);
    if (net.slow) return new Promise(() => undefined);
    if (!net.up) throw new TypeError('Failed to fetch');
    return new Response(url === scope || url.startsWith(`${scope}?`) ? net.page : `net ${url}`);
  };
  const open = async (name: string) => {
    const store = caches.get(name) ?? new Map<string, Response>();
    caches.set(name, store);
    return {
      match: async (url: string) => store.get(url)?.clone(),
      put: async (url: string, answer: Response) => void store.set(url, answer),
      addAll: async (urls: string[]) => {
        for (const url of urls) store.set(url, await fetchNow(url));
      },
    };
  };
  const heard: Record<string, (event: unknown) => void> = {};
  const install = (id = 'b2') => {
    const text = offlineWorker({ id, entry: ENTRY, files: [ENTRY, 'icon.svg'] });
    runInNewContext(text, {
      self: {
        registration: { scope },
        location: new URL(`${scope}sw.js`),
        addEventListener: (name: string, act: (event: unknown) => void) => (heard[name] = act),
      },
      caches: {
        open,
        keys: async () => [...caches.keys()],
        delete: async (name: string) => caches.delete(name),
      },
      fetch: fetchNow,
      URL,
      setTimeout: (act: () => void, ms: number) => setTimeout(act, ms),
    });
  };
  const wait = (name: string) =>
    new Promise<unknown>((resolve, reject) =>
      heard[name]?.({ waitUntil: (work: Promise<unknown>) => work.then(resolve, reject) }),
    );
  /** The worker's answer as text, or null when it lets the request pass. */
  const ask = async (address: string, mode = 'cors', method = 'GET'): Promise<string | null> => {
    let answer: Promise<Response> | null = null;
    heard.fetch?.({
      request: { url: new URL(address, scope).href, mode, method },
      respondWith: (response: Promise<Response>) => (answer = response),
    });
    return answer === null ? null : (await (answer as Promise<Response>)).text();
  };
  return { caches, net, install, wait, ask };
}

describe('M162 without internet', () => {
  it('keeps the page and every file, and opens them with the internet gone', async () => {
    const b = browser();
    b.install();
    await b.wait('install');
    b.net.up = false;
    expect(await b.ask('?ar=trogir', 'navigate')).toContain(ENTRY);
    expect(await b.ask(ENTRY)).toBe(`net ${ROOT}${ENTRY}`);
    expect(await b.ask('icon.svg')).toBe(`net ${ROOT}icon.svg`);
  });

  it('with the internet the page is always the newest, the files are the kept ones', async () => {
    const b = browser();
    b.install();
    await b.wait('install');
    b.net.page = 'a newer page';
    expect(await b.ask('', 'navigate')).toBe('a newer page');
    b.net.asked.length = 0;
    await b.ask(ENTRY);
    expect(b.net.asked).toEqual([]);
  });

  it('opens the kept page when the internet does not answer', async () => {
    vi.useFakeTimers();
    try {
      const b = browser();
      b.install();
      await b.wait('install');
      b.net.slow = true;
      const opened = b.ask('', 'navigate');
      await vi.advanceTimersByTimeAsync(5000);
      expect(await opened).toContain(ENTRY);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps nothing when the page still belongs to another version', async () => {
    const b = browser();
    b.net.page = '<script src="/sail/assets/index-OLD.js">';
    b.install();
    await expect(b.wait('install')).rejects.toThrow('another version');
    expect(b.caches.size).toBe(0);
  });

  it('forgets its own older version, never another site’s', async () => {
    const b = browser();
    for (const name of [
      'sail-offline:/sail/:b1',
      'sail-offline:/sail/next/:b1',
      'something else',
    ]) {
      b.caches.set(name, new Map());
    }
    b.install('b2');
    await b.wait('install');
    await b.wait('activate');
    expect([...b.caches.keys()].sort()).toEqual([
      'sail-offline:/sail/:b2',
      'sail-offline:/sail/next/:b1',
      'something else',
    ]);
  });

  it('the live site’s worker leaves the test sites below it, and other hosts, alone', async () => {
    const b = browser();
    b.install();
    await b.wait('install');
    expect(await b.ask('next/', 'navigate')).toBeNull();
    expect(await b.ask('pr-preview/pr-12/?m=learn', 'navigate')).toBeNull();
    expect(await b.ask('pr-preview/pr-12/icon.svg')).toBeNull();
    expect(await b.ask('https://gc.zgo.at/count.v4.js')).toBeNull();
    expect(await b.ask('icon.svg', 'cors', 'POST')).toBeNull();
  });
});

describe('M162 the own window', () => {
  it('keeps all that the app needs, not the picture for link previews', () => {
    const built = ['index.html', 'og-image.jpg', 'sw.js', 'assets/b.js', 'assets/a.css'];
    expect(offlineFiles(built)).toEqual(['assets/a.css', 'assets/b.js']);
  });

  it('is named so that a test version is not taken for the live app', () => {
    const names = (['release', 'next', 'preview'] as const).map(
      (channel) => (JSON.parse(webManifest(channel)) as { name: string }).name,
    );
    expect(new Set(names).size).toBe(3);
    expect(names[0]).toBe('Sail: learn and train');
  });
});
