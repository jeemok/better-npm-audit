// Small progressive enhancements: the page is fully readable without this file.
(() => {
  // Counting is off for automated browsers, for anyone who asks not to be tracked, and for copies of the
  // site hosted elsewhere.
  const { webdriver, doNotTrack, globalPrivacyControl } = navigator;
  const mayCount = location.hostname === 'jeemok.github.io' && !webdriver && doNotTrack !== '1' && !globalPrivacyControl;

  // Adds one to a daily total on the site's own counter. Sends only the name, never an ID.
  const count = (name) => {
    if (!mayCount) {
      return;
    }
    const options = { method: 'POST', body: `audit:${name}`, keepalive: true };
    fetch('https://rainscope-helper.jee-ict.workers.dev/count', options).catch(() => undefined);
  };

  // Cloudflare Web Analytics. Its script has no do-not-track check of its own, so it is loaded here and not
  // from the HTML. The token is public.
  if (mayCount) {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    script.dataset.cfBeacon = JSON.stringify({ token: '2d1d4eeef9cf4a27ae331b83facefd0d', spa: false });
    document.body.append(script);
  }

  count('open');
  document.querySelectorAll('a[data-count]').forEach((link) => {
    link.addEventListener('click', () => count(link.dataset.count));
  });

  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));

  const select = (tab) => {
    tabs.forEach((each) => {
      const selected = each === tab;
      each.setAttribute('aria-selected', String(selected));
      each.tabIndex = selected ? 0 : -1;
      document.getElementById(each.getAttribute('aria-controls')).classList.toggle('active', selected);
    });
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) {
        return;
      }
      const next = tabs[(index + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
  if (tabs.length) {
    select(tabs[0]);
  }

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        button.textContent = 'Copied';
        count(button.dataset.count);
      } catch {
        button.textContent = 'Press Ctrl+C';
      }
      setTimeout(() => (button.textContent = 'Copy'), 1600);
    });
  });

  // Refresh the download totals from npm. The numbers in the HTML stay if this fails.
  const format = (count) => {
    if (count >= 1e6) {
      return `${(count / 1e6).toFixed(1)}M`;
    }
    return `${Math.round(count / 1e3)}K`;
  };

  document.querySelectorAll('[data-downloads]').forEach(async (element) => {
    try {
      const response = await fetch(`https://api.npmjs.org/downloads/point/${element.dataset.downloads}/better-npm-audit`);
      const { downloads, end } = await response.json();
      if (!response.ok || !(downloads > 0)) {
        return;
      }
      element.textContent = format(downloads);
      const date = new Date(`${end}T00:00:00Z`);
      const label = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      document.querySelector('[data-downloads-date]').textContent = `as of ${label}`;
    } catch {
      // Offline or blocked: keep the numbers already on the page
    }
  });
})();
