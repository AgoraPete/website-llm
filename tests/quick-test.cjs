const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('http://localhost:8080/', { waitUntil: 'networkidle', timeout: 15000 });

  const title = await page.title();
  console.log('Title:', title);

  const options = await page.evaluate(() => {
    const sel = document.getElementById('model-select');
    return Array.from(sel.options).map(o => ({ value: o.value, text: o.text }));
  });
  console.log('Models:', options.map(o => o.text).join(' | '));

  const hasTernary = options.some(o => o.value === 'bonsai-ternary');
  console.log('Has ternary:', hasTernary);

  if (errors.length > 0) {
    console.log('JS errors:', errors.join('\n'));
  } else {
    console.log('No JS errors');
  }

  await page.selectOption('#model-select', 'bonsai-ternary');
  await new Promise(r => setTimeout(r, 1000));
  const selected = await page.evaluate(() => document.getElementById('model-select').value);
  console.log('Selected:', selected);

  await browser.close();
})();
