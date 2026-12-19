// Small progressive enhancements: the page is fully readable without this file.
(() => {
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
