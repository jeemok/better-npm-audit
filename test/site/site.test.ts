import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const root = path.join(__dirname, '../..');
const read = (file: string): string => fs.readFileSync(path.join(root, file), 'utf8');

const SITE_URL = 'https://jeemok.github.io/better-npm-audit/';
// Files the Pages workflow copies into the site at deploy time, so they are not in `site/`
const COPIED: Record<string, string> = { 'llms.txt': 'llms.txt', 'llms-full.txt': 'README.md' };
// Flags shown on the site that belong to npm, or that every command has
const OTHER_FLAGS = ['--audit-level', '--omit', '--save-dev', '--help', '--version'];

const toText = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const exists = (file: string): boolean => file in COPIED || fs.existsSync(path.join(root, 'site', file || 'index.html'));

interface JsonLdNode {
  '@type': string;
  mainEntity?: { name: string; acceptedAnswer: { text: string } }[];
}

describe('Marketing site', () => {
  let html = '';
  let jsonLd = '';

  before(() => {
    html = read('site/index.html');
    jsonLd = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  });

  it('should describe the software and the FAQ in JSON-LD', () => {
    const types = (JSON.parse(jsonLd)['@graph'] as JsonLdNode[]).map((node) => node['@type']);
    expect(types).to.include.members(['WebSite', 'SoftwareApplication', 'FAQPage']);
  });

  it('should keep the FAQ in JSON-LD the same as the visible FAQ', () => {
    const visible: string[][] = [];
    const item = /<summary>((?:(?!<\/summary>)[\s\S])*)<\/summary>\s*<p>([\s\S]*?)<\/p>/g;
    for (let match = item.exec(html); match; match = item.exec(html)) {
      visible.push([toText(match[1]), toText(match[2])]);
    }
    const faq = (JSON.parse(jsonLd)['@graph'] as JsonLdNode[]).find((node) => node['@type'] === 'FAQPage');
    const structured = (faq?.mainEntity ?? []).map((question) => [question.name, question.acceptedAnswer.text]);

    expect(visible.length).to.be.greaterThan(5);
    expect(structured).to.deep.equal(visible);
  });

  it('should not have broken local links, assets or anchors', () => {
    const links = (html.match(/(?:href|src)="[^"]*"/g) || []).map((link) => link.replace(/^\w+="|"$/g, ''));
    const absolute = (html.match(new RegExp(`${SITE_URL}[\\w./-]*`, 'g')) || []).map((url) => url.slice(SITE_URL.length));

    const anchors = links.filter((link) => link.startsWith('#'));
    const files = links.filter((link) => !/^(#|https?:|mailto:|data:)/.test(link)).concat(absolute);

    expect(anchors.filter((anchor) => !html.includes(`id="${anchor.slice(1)}"`))).to.deep.equal([]);
    expect(files.filter((file) => !exists(file))).to.deep.equal([]);
  });

  it('should only show flags that the CLI has', () => {
    const known = (read('index.ts').match(/\.option\(\s*'[^']+'/g) || [])
      .map((option) => (option.match(/--[a-z-]+/) || [''])[0])
      .concat(OTHER_FLAGS);
    const body = html.slice(html.indexOf('<body'));
    const shown = `${toText(body)} ${jsonLd}`.match(/(?<![\w-])--[a-z][a-z-]*/g) || [];

    expect(shown.length).to.be.greaterThan(5);
    expect(shown.filter((flag) => !known.includes(flag))).to.deep.equal([]);
  });

  it('should be listed in the sitemap under its canonical URL', () => {
    expect(html).to.include(`<link rel="canonical" href="${SITE_URL}"`);
    expect(read('site/sitemap.xml')).to.include(`<loc>${SITE_URL}</loc>`);
  });

  it('should only count names that the counter accepts', () => {
    const names = (html.match(/data-count="[^"]*"/g) || []).map((name) => name.slice(12, -1));
    expect(Array.from(new Set(names)).sort()).to.deep.equal(['coffee', 'copy-install', 'copy-prompt', 'copy-run', 'github', 'npm']);

    const uncounted = (html.match(/<button[^>]*data-copy[^>]*>/g) || []).filter((button) => !button.includes('data-count='));
    expect(uncounted).to.deep.equal([]);
  });

  describe('visit counter', () => {
    // Runs main.js against a page with one link, and returns the scripts it loaded and the counts it sent
    const visit = (hostname: string, browser: Record<string, unknown> = {}): string[] => {
      const sent: string[] = [];
      const body = { append: (script: { src: string }) => sent.push(script.src) };
      let click = (): void => undefined;
      const link = { dataset: { count: 'github' }, addEventListener: (_: string, listener: () => void) => (click = listener) };
      vm.runInNewContext(read('site/main.js'), {
        document: {
          body,
          createElement: () => ({ dataset: {} }),
          querySelectorAll: (selector: string) => (selector === 'a[data-count]' ? [link] : []),
        },
        fetch: (_: string, options: { body: string }) => {
          sent.push(options.body);
          return Promise.reject(new Error('Counter is down'));
        },
        location: { hostname },
        navigator: browser,
      });
      click();
      return sent;
    };

    it('should count a visit and a click, and carry on when the counter fails', () => {
      expect(visit('jeemok.github.io')).to.deep.equal([
        'https://static.cloudflareinsights.com/beacon.min.js',
        'audit:open',
        'audit:github',
      ]);
    });

    it('should not count other hosts, automated browsers or people who ask not to be tracked', () => {
      expect(visit('localhost')).to.deep.equal([]);
      expect(visit('jeemok.github.io', { webdriver: true })).to.deep.equal([]);
      expect(visit('jeemok.github.io', { doNotTrack: '1' })).to.deep.equal([]);
      expect(visit('jeemok.github.io', { globalPrivacyControl: true })).to.deep.equal([]);
    });
  });

  it('should deploy `site/` together with the files copied into it', () => {
    const workflow = read('.github/workflows/pages.yml');
    expect(workflow).to.include('path: site');
    Object.entries(COPIED).forEach(([target, source]) => expect(workflow).to.include(`cp ${source} site/${target}`));
  });

  // Google checks this file again later, so removing it loses the site's verification
  it('should keep the Google Search Console verification file', () => {
    const file = 'google28062010cdf01c71.html';
    expect(read(`site/${file}`)).to.equal(`google-site-verification: ${file}`);
  });

  // Bing checks this file again later too
  it('should keep the Bing Webmaster Tools verification file', () => {
    expect(read('site/BingSiteAuth.xml')).to.include('<user>BADC78A3B89448736EB0944F8C8CF2EE</user>');
  });
});
