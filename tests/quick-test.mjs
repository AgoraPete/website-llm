import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

// Listen for console errors
const errors = [];
page.on('pageerror', err => errors.push(err.message));
page.on('console', msg => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await page.goto('http://localhost:8080/', { waitUntil: 'networkidle' });

// Check page loaded
const title = await page.title();
console.log('Title:', title);

// Check model selector has ternary option
const options = await page.evaluate(() => {
  const sel = document.getElementById('model-select');
  return Array.from(sel.options).map(o => ({ value: o.value, text: o.text }));
});
console.log('Models:', options.map(o => o.text).join(' | '));

// Check for ternary
const hasTernary = options.some(o => o.value === 'bonsai-ternary');
console.log('Has ternary option:', hasTernary);

// Check for JS errors
if (errors.length > 0) {
  console.log('JS errors:', errors.join('\n'));
} else {
  console.log('No JS errors');
}

// Try selecting ternary model (don't wait for download)
await page.selectOption('#model-select', 'bonsai-ternary');
await new Promise(r => setTimeout(r, 1000));
const selected = await page.evaluate(() => document.getElementById('model-select').value);
console.log('Selected model:', selected);

await browser.close();
