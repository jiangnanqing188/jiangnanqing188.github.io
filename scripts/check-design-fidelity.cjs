'use strict';

// Run AFTER the main implementation's build; never builds or edits the site.
// NODE_PATH=/home/jnq/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules node scripts/check-design-fidelity.cjs
// FIDELITY_QA_DIR (or Fidelity_QA_DIR) overrides the default /tmp screenshot folder.
// These are measurable browser regressions, NOT a pixel-perfect design verdict.
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });

async function main() {
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  const path = require('node:path');
  const http = require('node:http');
  const {createHash} = require('node:crypto');
  const {chromium} = require('playwright');
  const {DURATION} = require('./video/create-tuning-film.cjs');
  const repo = path.resolve(__dirname, '..');
  const root = path.join(repo, 'public');
  const qa = process.env.FIDELITY_QA_DIR || process.env.Fidelity_QA_DIR || fs.mkdtempSync('/tmp/design-fidelity-');
  fs.mkdirSync(qa, {recursive: true});
  assert.ok(fs.existsSync(path.join(root, 'index.html')), 'Build the site before running this checker.');
  const panorama = '/img/fieldnotes/reading-route.webp';
  const notebook = '/img/fieldnotes/about-notebook-ce22731fe9.webp';
  const film = '/media/tuning-workshop.mp4';
  const photo = '/img/covers/ruikang-national-first.jpg';
  const photoSha = 'ea4ddecc8155c479504be99edb254102094d69eadb4c8abd92fc7685e48c250f';
  const projectImages = {
    ruikang: '/img/workshop/ruikang-blueprint.webp',
    pharmacy: '/img/covers/notebook/20261105/pharmacy-dual-robots.webp',
    yolov5: '/img/covers/notebook/20261105/yolov5-pollination.webp',
    iscc: '/img/covers/notebook/20261105/iscc-secure-factory.webp'
  };
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  const sourceBytes = url => fs.readFileSync(path.join(repo, 'source', decodeURIComponent(url)));
  const generatedBytes = url => fs.readFileSync(path.join(root, decodeURIComponent(url)));
  const report = {scope: 'Local generated-site regression, not pixel-perfect fidelity or production deployment verification', groups: [], screenshots: qa};
  const types = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8', '.json': 'application/json'};
  // Serve the real public tree, with byte ranges for native Chrome media controls.
  const server = http.createServer((req, res) => {
    let file;
    try { file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); }
    catch { res.writeHead(400).end(); return; }
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
    const size = fs.statSync(file).size;
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    let start = 0, end = size - 1;
    if (req.headers.range) {
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (!range || (!range[1] && !range[2])) { res.writeHead(416).end(); return; }
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      end = range[1] && range[2] ? Math.min(Number(range[2]), end) : end;
      if (start > end || start >= size) { res.writeHead(416, {'Content-Range': `bytes */${size}`}).end(); return; }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = fs.createReadStream(file, {start, end});
    res.on('close', () => stream.destroy());
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  async function group(name, run) {
    try { const evidence = await run(); report.groups.push({name, passed: true, evidence}); console.log(`PASS ${name}`); }
    catch (error) { report.groups.push({name, passed: false, error: error.stack}); console.error(`FAIL ${name}: ${error.message}`); }
  }
  async function withPage(viewport, js, run) {
    const context = await browser.newContext({viewport, javaScriptEnabled: js, reducedMotion: 'reduce', isMobile: viewport.width < 500, hasTouch: viewport.width < 500});
    // Tests are deliberately local. No comments, analytics or other external requests.
    await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    const page = await context.newPage();
    const badLocalResponses = [];
    page.on('response', response => { if (response.url().startsWith(base + '/') && response.status() >= 400) badLocalResponses.push(`${response.status()} ${response.url()}`); });
    try {
      const evidence = await run(page);
      assert.deepEqual(badLocalResponses, [], 'Observed missing/failed local page resources');
      return evidence;
    } catch (error) {
      await page.screenshot({path: path.join(qa, `failure-${report.groups.length + 1}.png`)}).catch(() => {});
      throw error;
    } finally { await context.close(); }
  }
  async function visit(page, route) {
    const response = await page.goto(base + route, {waitUntil: 'load'});
    assert.equal(response.status(), 200, `${route}: actual route must return 200, no 404 fallback`);
    await page.evaluate(() => document.fonts.ready);
  }
  async function noOverflow(page, label) {
    const dimensions = await page.evaluate(() => ({width: innerWidth, html: document.documentElement.scrollWidth, body: document.body.scrollWidth}));
    if (dimensions.html > dimensions.width + 1 || dimensions.body > dimensions.width + 1) {
      const offenders = await page.locator('body *').evaluateAll(elements => elements.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).slice(0, 8).map(e => ({tag: e.tagName, class: e.className?.baseVal ?? e.className, right: e.getBoundingClientRect().right})));
      assert.fail(`${label}: horizontal overflow ${JSON.stringify({ ...dimensions, offenders })}`);
    }
  }
  async function stableDarkTheme(page) {
    await page.waitForFunction(() => {
      if (document.documentElement.dataset.theme !== 'dark') return false;
      const body = getComputedStyle(document.body);
      const color = token => {
        const sample = document.createElement('span');
        sample.style.color = `var(${token})`;
        document.body.append(sample);
        const value = getComputedStyle(sample).color;
        sample.remove();
        return value;
      };
      return body.backgroundColor === color('--lab-paper') && body.color === color('--lab-ink');
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return page.evaluate(() => ({background: getComputedStyle(document.body).backgroundColor, ink: getComputedStyle(document.body).color}));
  }
  async function image(page, selector, expected, transparent = false) {
    const img = page.locator(selector);
    assert.equal(await img.count(), 1, `${selector}: expected a unique real image`);
    assert.equal(await img.getAttribute('src'), expected, `${selector}: wrong production image`);
    await img.evaluate(async element => { element.loading = 'eager'; await element.decode(); });
    const info = await img.evaluate((element, alphaRequired) => {
      const result = {width: element.naturalWidth, height: element.naturalHeight, fit: getComputedStyle(element).objectFit};
      if (alphaRequired) {
        const canvas = document.createElement('canvas');
        canvas.width = 128; canvas.height = 128;
        const ctx = canvas.getContext('2d'); ctx.drawImage(element, 0, 0, 128, 128);
        const pixels = ctx.getImageData(0, 0, 128, 128).data;
        let clear = 0, opaque = 0;
        for (let i = 3; i < pixels.length; i += 4) { if (pixels[i] < 16) clear++; if (pixels[i] > 240) opaque++; }
        result.clearFraction = clear / (128 * 128); result.opaqueFraction = opaque / (128 * 128);
      }
      return result;
    }, transparent);
    assert.ok(info.width >= 200 && info.height >= 150, `${selector}: actual image did not decode at a usable size`);
    if (transparent) {
      assert.ok(info.clearFraction > .03 && info.opaqueFraction > .1, `${selector}: must be artwork with real transparent background, not an opaque full-page mockup: ${JSON.stringify(info)}`);
      assert.notEqual(info.fit, 'cover', `${selector}: must not crop the transparent production art`);
    }
    const response = await page.request.get(base + expected);
    assert.equal(response.status(), 200, `${expected}: asset HTTP status`);
    assert.equal(sha(await response.body()), sha(sourceBytes(expected)), `${expected}: served image differs from source`);
    assert.equal(sha(generatedBytes(expected)), sha(sourceBytes(expected)), `${expected}: stale generated image`);
    return info;
  }
  async function fullProjectCover(frame) {
    const img = frame.locator('img');
    await img.evaluate(el => el.decode());
    assert.equal(await frame.getAttribute('data-preview'), '');
    const size = await img.evaluate(el => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const scales = [box.width / el.naturalWidth, box.height / el.naturalHeight];
      const scale = style.objectFit === 'contain' ? Math.min(...scales) : Math.max(...scales);
      return {fit: style.objectFit, boxWidth: box.width, boxHeight: box.height,
        artworkWidth: el.naturalWidth * scale, artworkHeight: el.naturalHeight * scale};
    });
    assert.equal(size.fit, 'contain', 'Expanded cover must preserve the whole illustration');
    assert.ok(size.artworkWidth <= size.boxWidth + 1 && size.artworkHeight <= size.boxHeight + 1);
    return size;
  }
  async function versionsAndFonts(page) {
    const urls = await page.locator('link[rel="stylesheet"], script[src]').evaluateAll(elements => elements.map(e => e.getAttribute('href') || e.getAttribute('src')));
    const assets = [];
    for (const asset of ['/css/notebook.css', '/js/notebook.js', '/css/reading-map.css', '/js/reading-map.js']) {
      const matches = urls.filter(value => new URL(value, base).pathname === asset);
      assert.equal(matches.length, 1, `${asset}: expected one versioned layout asset`);
      const url = new URL(matches[0], base);
      const bytes = generatedBytes(asset);
      assert.equal(sha(bytes), sha(fs.readFileSync(path.join(repo, 'themes/notebook/source', asset))), `${asset}: build is stale relative to the current theme`);
      // Accept actual digest prefixes, independent of a particular hash algorithm.
      const tokens = [...url.searchParams.values(), ...(path.basename(url.pathname).match(/[a-f0-9]{8,128}/gi) || [])];
      const token = tokens.find(value => /^[a-f0-9]{8,128}$/i.test(value) && ['sha256', 'sha1', 'md5', 'sha384', 'sha512'].some(algorithm => createHash(algorithm).update(bytes).digest('hex').startsWith(value.toLowerCase())));
      assert.ok(token, `${asset}: URL must carry a real content digest, not a fixed cache constant (${matches[0]})`);
      const response = await page.request.get(url.href);
      assert.equal(response.status(), 200); assert.equal(sha(await response.body()), sha(bytes));
      assets.push({url: matches[0], digestPrefix: token});
    }
    assert.notEqual(assets[0].digestPrefix, assets[1].digestPrefix, 'CSS and JS must be individually versioned by their different contents');
    const fonts = await page.evaluate(() => {
      const family = getComputedStyle(document.querySelector('h1')).fontFamily;
      return {family, loaded: [...document.fonts].filter(f => f.status === 'loaded' && family.includes(f.family.replace(/["']/g, ''))).map(f => f.family), resources: performance.getEntriesByType('resource').filter(r => /\/fonts\/.*\.woff2?(?:\?|$)/.test(r.name)).map(r => r.name)};
    });
    assert.ok(fonts.loaded.length && fonts.resources.length, `A local display font must actually load and participate in h1 styling: ${JSON.stringify(fonts)}`);
    for (const url of fonts.resources) {
      const response = await page.request.get(url); assert.equal(response.status(), 200, `${url}: font status`);
      assert.equal(sha(await response.body()), sha(sourceBytes(new URL(url).pathname)), 'Served font differs from source');
    }
    return {assets, fonts};
  }
  async function nativePlayButton(page) {
    const video = page.locator('[data-tuning-player] video');
    await video.scrollIntoViewIfNeeded();
    const box = await video.boundingBox();
    assert.ok(box && box.width > 250 && box.height > 140, 'Native player must have a usable visible control area');
    await page.mouse.move(box.x + 24, box.y + box.height - 48);
    await page.mouse.click(box.x + 24, box.y + box.height - 48);
  }
  async function eventually(check, message, timeout = 5000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await check()) return;
      // Node-side polling also works when application JavaScript is disabled.
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.fail(message);
  }
  async function playback(page, js, label) {
    await visit(page, '/');
    const details = page.locator('details[data-tuning-player]');
    const video = details.locator('video');
    assert.equal(await details.count(), 1);
    assert.equal(await details.getAttribute('open'), null, 'Video must be collapsed by default');
    assert.equal(await page.locator('.landscape').isVisible(), true);
    assert.equal(await video.isVisible(), false);
    assert.equal(await video.locator('source').getAttribute('src'), film);
    assert.equal(await video.locator('track[kind="captions"]').getAttribute('src'), '/media/tuning-workshop.zh-CN.vtt');
    assert.equal(await video.evaluate(v => v.controls && !v.autoplay), true, 'Keep native controls without autoplay');
    await details.locator('summary').click();
    await eventually(() => details.evaluate(el => el.open), 'Native details did not open');
    assert.equal(await video.isVisible(), true);
    assert.equal(await page.locator('.landscape').isVisible(), true, 'Film must not replace the map');
    const note = await page.locator('.feature-note').boundingBox();
    const screen = await details.locator('.tuning-screen').boundingBox();
    assert.ok(note.y + note.height <= screen.y, 'Opening the film must not cover the featured note');
    assert.equal(await details.locator('.return-label').isVisible(), true);
    assert.equal(await video.evaluate(v => v.paused), true, 'Opening player must not autoplay');
    await noOverflow(page, `${label} film player`);
    if (js) {
      await video.evaluate(async v => { const poster = new Image(); poster.src = v.poster; await poster.decode(); });
      await details.screenshot({path: path.join(qa, `${label}-film-poster.png`)});
    }
    await nativePlayButton(page);
    await eventually(() => video.evaluate(v => !v.paused && v.currentTime > .2), 'Native play did not advance the actual video timeline', 15000);
    const duration = await video.evaluate(v => v.duration);
    assert.ok(Math.abs(duration - DURATION) < .1, `Real decoded video must be ${DURATION} seconds, got ${duration}`);
    await nativePlayButton(page);
    await eventually(() => video.evaluate(v => v.paused), 'Native pause/closing did not stop the video');
    if (js) {
      await video.evaluate(v => { v.currentTime = 21.5; });
      await eventually(() => video.evaluate(v => !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - 21.5) < .1),
        'Could not seek to the middle of the real movie');
      await details.screenshot({path: path.join(qa, `${label}-film-loaded.png`)});
    }
    const pausedAt = await video.evaluate(v => v.currentTime);
    await page.waitForTimeout(250);
    assert.ok(Math.abs(await video.evaluate(v => v.currentTime) - pausedAt) < .1, 'Pause must actually stop the timeline');
    // Also verify the script's close-while-playing pause contract.
    if (js) {
      await nativePlayButton(page);
      await eventually(() => video.evaluate(v => !v.paused), 'Native play did not resume the video');
    }
    await details.locator('summary').click();
    await eventually(() => details.evaluate(el => !el.open), 'Native details did not close');
    await eventually(() => video.evaluate(v => v.paused), 'Native pause/closing did not stop the video');
    assert.equal(await details.locator('.watch-label').isVisible(), true);
    assert.equal(await page.locator('.landscape').isVisible(), true);
    assert.equal(await video.isVisible(), false);
    if (js) {
      await page.locator('[data-theme-toggle]').click();
      await stableDarkTheme(page);
      await details.locator('summary').click();
      await noOverflow(page, `${label} dark film player`);
      await details.screenshot({path: path.join(qa, `${label}-film-dark.png`)});
    }
    return {javaScript: js, duration, controls: 'Clicked native Chromium play/pause; timeline advanced/stopped; collapsed film'};
  }

  try {
    browser = await chromium.launch({executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome', headless: true, args: ['--no-sandbox']});
    for (const [label, viewport] of [['desktop', {width: 1440, height: 1000}], ['mobile', {width: 390, height: 844}]]) {
      await group(`${label}: reading map / first-screen actions / transparent artwork / real fonts and cache versions`, () => withPage(viewport, true, async page => {
        await visit(page, '/');
        const assets = await versionsAndFonts(page);
        const art = {
          map: await image(page, '.landscape', panorama),
          car: await image(page, '.vehicle img', '/img/fieldnotes/reading-postbot.webp', true),
          jiang: await image(page, '.lucky img', '/img/fieldnotes/reading-jiang.webp', true)
        };
        const heading = await page.locator('#route-title').evaluate(element => {
          const tops = [];
          const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walk.nextNode()) {
            const node = walk.currentNode;
            for (let i = 0; i < node.length; i++) {
              if (!node.textContent[i].trim()) continue;
              const range = document.createRange(); range.setStart(node, i); range.setEnd(node, i + 1);
              const top = range.getBoundingClientRect().top;
              if (!tops.some(y => Math.abs(top - y) < 2)) tops.push(top);
            }
          }
          return {text: element.innerText.split('\n').map(line => line.trim()).filter(Boolean), lines: tops.length, size: parseFloat(getComputedStyle(element).fontSize)};
        });
        assert.deepEqual(heading.text, ['阅读地图']);
        assert.equal(heading.lines, 1, `${label}: the map title must fit on one line`);
        assert.ok(heading.size >= (label === 'desktop' ? 30 : 21) && heading.size <= (label === 'desktop' ? 38 : 26));
        assert.equal(await page.locator('[data-tuning-player] video').isVisible(), false);
        for (const selector of ['.landscape', '.vehicle', '.read', '.lucky', '.collection']) {
          const box = await page.locator(selector).boundingBox();
          assert.ok(box && box.y >= 0 && box.y + box.height <= viewport.height, `${label}: ${selector} should be on screen`);
        }
        const strip = await page.locator('.result-strip').boundingBox();
        const selected = await page.locator('#selected-title').boundingBox();
        assert.ok(strip && selected && selected.y >= strip.y + strip.height, 'Team results introduce the project section');
        for (const selector of ['.home-latest', '.home-featured']) {
          const section = await page.locator(selector).boundingBox();
          assert.ok(section && section.y + section.height <= strip.y + 1, `${selector} must precede project results`);
        }
        const award = page.getByRole('link', {name: '睿抗 · 全国总决赛一等奖', exact: true});
        const awardRect = await award.boundingBox();
        assert.ok(awardRect && awardRect.y >= strip.y && awardRect.y + awardRect.height <= strip.y + strip.height);
        assert.equal(await award.getAttribute('href'), '/projects/ruikang/');
        const links = await page.locator('.result-strip a').evaluateAll(elements => elements.map(e => e.getAttribute('href')));
        assert.deepEqual(links, ['/about/#results', '/projects/ruikang/', '/projects/#project-yolov5', '/projects/#project-iscc', '/projects/', '/archives/']);
        assert.equal(await page.getByRole('link', {name: 'ISCC 2026 · 全国总决赛一等奖', exact: true}).getAttribute('href'), '/projects/#project-iscc');
        for (const link of links) assert.equal((await page.request.get(base + link)).status(), 200, `Result strip link: ${link}`);
        await noOverflow(page, `${label} home`);
        await page.screenshot({path: path.join(qa, `${label}-home-light.png`)});
        await page.locator('[data-theme-toggle]').click();
        await stableDarkTheme(page);
        await noOverflow(page, `${label} dark home`);
        await page.screenshot({path: path.join(qa, `${label}-home-dark.png`)});
        return {heading, strip, selected, awardRect, art, ...assets};
      }));
      await group(`${label}: about illustration + original avatar / public contact / actual section navigation`, () => withPage(viewport, true, async page => {
        await visit(page, '/about/');
        const art = await image(page, '.about-notebook', notebook, true);
        await image(page, '.about-avatar', '/img/avatar.jpg');
        const illustration = await page.locator('.about-notebook').boundingBox();
        const avatar = await page.locator('.about-avatar').boundingBox();
        assert.ok(illustration && avatar && illustration.width >= (label === 'desktop' ? 300 : 200) && illustration.height >= 160, 'About must retain a substantial real illustration, not only the avatar');
        assert.ok(illustration.width > avatar.width * 1.5, 'Illustration and portrait must remain separate, differently scaled images');
        const contacts = await page.locator('#main').evaluate(main => ({text: main.innerText, hrefs: [...main.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))}));
        const emails = [...new Set((contacts.text + '\n' + contacts.hrefs.join('\n')).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi))];
        assert.deepEqual(emails, ['jiangnanqingwqw@163.com'], 'Only the approved public email may be shown');
        assert.ok(contacts.hrefs.includes('mailto:jiangnanqingwqw@163.com'));
        assert.ok(!contacts.hrefs.some(href => /^(tel:|weixin:)|wpa\.qq|qm\.qq/i.test(href)), 'Unexpected phone/WeChat/QQ contact link');
        assert.ok(!/(?:^|\D)1[3-9]\d{9}(?:\D|$)|(?:QQ|微信|wechat)\s*[:：号]?\s*[a-zA-Z0-9_-]{5,}/i.test(contacts.text), 'Unexpected extra contact identifier');
        assert.equal(await page.locator('.award').filter({hasText: '睿抗智能侦察车'}).locator('.award-result').innerText(), '全国总决赛一等奖');
        await noOverflow(page, `${label} about`);
        await page.screenshot({path: path.join(qa, `${label}-about-light.png`)});
        const nav = page.locator('nav[aria-label="关于页导航"]');
        const anchors = await nav.locator('a').evaluateAll(elements => elements.map(a => a.getAttribute('href')));
        assert.deepEqual(anchors, ['#practice', '#skills', '#journey', '#results', '#contact']);
        for (const href of anchors) {
          const link = nav.locator(`a[href="${href}"]`);
          if (!await link.isVisible()) await page.locator('.about-index summary').click();
          await link.click();
          await page.waitForFunction(id => {
            const el = document.getElementById(id); if (!el) return false;
            const rect = el.getBoundingClientRect();
            return decodeURIComponent(location.hash) === '#' + id && rect.top < innerHeight && rect.bottom > 0;
          }, href.slice(1));
        }
        await page.evaluate(() => scrollTo(0, 0));
        await page.locator('[data-theme-toggle]').click();
        await stableDarkTheme(page);
        await noOverflow(page, `${label} dark about`);
        await page.screenshot({path: path.join(qa, `${label}-about-dark.png`)});
        return {art, illustration, avatar, emails, navigationTargets: anchors};
      }));
    }
    for (const width of [320, 390]) {
      await group(`mobile ${width}px: search and page anchors land clear of sticky navigation`, () => withPage({width, height: 844}, true, async page => {
        await visit(page, '/');
        await page.getByRole('link', {name: '搜索文章', exact: true}).tap();
        await page.waitForURL('**/archives/#search');
        await page.evaluate(() => document.fonts.ready);
        const field = page.locator('.search-box');
        assert.ok(await page.getByRole('searchbox').evaluate(el => document.activeElement === el));
        const {headerBottom, fieldTop, labelTop} = await field.evaluate(el => ({
          headerBottom: document.querySelector('.site-header').getBoundingClientRect().bottom,
          fieldTop: el.getBoundingClientRect().top,
          labelTop: el.querySelector('label').getBoundingClientRect().top,
        }));
        assert.ok(Math.min(fieldTop, labelTop) >= headerBottom + 3,
          `Search field/label is too close to or under the header: field ${fieldTop}, label ${labelTop}, header ${headerBottom}`);
        await page.screenshot({path: path.join(qa, `mobile-${width}-search-anchor.png`)});
        const anchors = [];
        for (const [route, id] of [['/projects/ruikang/', 'responsibility'], ['/projects/', 'project-yolov5'], ['/about/', 'field-deck']]) {
          await visit(page, `${route}#${id}`);
          const landing = await page.locator(`#${id}`).evaluate(el => ({
            target: Math.round(el.getBoundingClientRect().top),
            header: Math.round(document.querySelector('.site-header').getBoundingClientRect().bottom),
          }));
          assert.ok(landing.target >= landing.header + 3, `${route}#${id} starts under the header: ${JSON.stringify(landing)}`);
          anchors.push({route, id, ...landing});
          if (width === 390) await page.screenshot({path: path.join(qa, `mobile-anchor-${id}.png`)});
        }
        return {headerBottom, fieldTop, labelTop, anchors};
      }));
    }
    for (const [label, viewport] of [['desktop', {width: 1440, height: 1000}], ['mobile', {width: 390, height: 844}]]) {
      await group(`${label}: project tabs, real search / stable filters and code-copy states`, () => withPage(viewport, true, async page => {
        await visit(page, '/projects/');
        const project = page.locator('#project-ruikang .project-cover');
        assert.ok(await project.locator('.project-cover-tab').isVisible(), 'Touch must not need hover to discover the link');
        await page.screenshot({path: path.join(qa, `${label}-projects-light.png`)});
        await project.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL('**/projects/ruikang/');
        await noOverflow(page, `${label} project detail`);
        await page.screenshot({path: path.join(qa, `${label}-project-detail-light.png`)});

        const indexRequest = page.waitForResponse(response => new URL(response.url()).pathname === '/search.xml');
        await visit(page, '/archives/');
        const search = page.getByRole('searchbox', {name: '搜索标题、标签或正文'});
        const fieldLabel = page.locator('label[for="search"]');
        const labelRest = (await fieldLabel.boundingBox()).y;
        const filters = page.locator('[data-filter]');
        const original = await page.locator('[data-note]').count();
        const chipPositions = () => filters.evaluateAll(chips => chips.map(chip => {
          const {x, y, width, height} = chip.getBoundingClientRect();
          return [x, y, width, height];
        }));
        await noOverflow(page, `${label} archive`);
        await page.screenshot({path: path.join(qa, `${label}-archive-light.png`)});
        if (label === 'desktop') await page.keyboard.press('/');
        else await fieldLabel.tap();
        assert.ok(await search.evaluate(el => el === document.activeElement));
        assert.ok((await fieldLabel.boundingBox()).y < labelRest - 10, 'The real label must lift away from the field value');
        assert.equal(await fieldLabel.evaluate(el => getComputedStyle(el).transitionDuration), '0s', 'Reduced motion still lifts the label instantly');
        await search.fill('数据飞轮');
        assert.equal((await indexRequest).status(), 200);
        await page.waitForFunction(() => document.querySelector('#result-count').textContent === '1 篇记录');
        assert.equal(await page.locator('.archive-digit-strip').evaluate(el => el.style.transform), 'translateY(-1em)', 'Reduced motion shows the final count immediately');
        assert.match(await page.locator('[data-note]:visible h3').innerText(), /YOLOv5/);
        await search.fill('无匹配项--not-found--');
        assert.ok(await page.locator('#empty-state').isVisible());
        await page.locator('[data-reset-search]').click();
        assert.equal(await page.locator('[data-note]:visible').count(), original);
        assert.ok(await search.evaluate(el => el === document.activeElement));
        const before = await chipPositions();
        const selected = page.getByRole('button', {name: '成长记录', exact: true});
        if (label === 'desktop') { await selected.focus(); await page.keyboard.press('Space'); }
        else await selected.tap();
        assert.equal(await selected.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('[data-filter][aria-pressed="true"]').count(), 1);
        assert.deepEqual(await chipPositions(), before, 'Selection must not shift a chip or wrap line');
        const shown = await page.locator('[data-note]:visible').evaluateAll(rows => rows.map(row => row.dataset.category));
        assert.ok(shown.length > 0 && shown.length < original);
        assert.ok(shown.every(category => category === '成长记录'));
        const view = name => page.getByRole('group', {name: '文章显示方式'}).getByRole('button', {name});
        const matches = () => page.locator('[data-note]:visible a').evaluateAll(links => links.map(a => a.pathname));
        const filteredPaths = await matches();
        if (label === 'desktop') { await view('目录').focus(); await page.keyboard.press('Enter'); }
        else await view('目录').tap();
        assert.equal(await view('目录').getAttribute('aria-pressed'), 'true');
        assert.deepEqual(await matches(), filteredPaths, 'Directory keeps the same filtered links and order');
        assert.equal(await page.locator('.archive-photo:visible').count(), 0);
        assert.equal(await page.locator('[data-note] h3:visible').count(), shown.length);
        await noOverflow(page, `${label} archive directory`);
        await page.screenshot({path: path.join(qa, `${label}-archive-directory.png`)});
        await view('图文').click();
        assert.deepEqual(await matches(), filteredPaths);
        assert.equal(await page.locator('.archive-photo:visible').count(), shown.length);
        await page.locator('[data-theme-toggle]').click();
        await stableDarkTheme(page);
        await noOverflow(page, `${label} dark archive`);
        await page.screenshot({path: path.join(qa, `${label}-archive-dark.png`)});

        await visit(page, '/2026/01/29/YOLOv5模型训练/');
        await noOverflow(page, `${label} reading`);
        await page.screenshot({path: path.join(qa, `${label}-reading-dark.png`)});
        const verification = page.locator('.verification');
        assert.ok(await verification.locator('.lab-repro').isHidden());
        await verification.locator('summary').click();
        assert.ok(await verification.locator('.lab-repro').isVisible());
        assert.ok(await verification.locator('.entry-facts').isVisible());
        await noOverflow(page, `${label} expanded verification`);
        await verification.locator('summary').click();
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: base});
        const figure = page.locator('.prose figure.highlight').last();
        const copy = figure.getByRole('button', {name: '复制这段代码'});
        const code = await figure.locator('.code pre').textContent();
        if (label === 'desktop') { await copy.focus(); await page.keyboard.press('Enter'); }
        else await copy.tap();
        await figure.getByRole('status').filter({hasText: '代码已复制'}).waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code, 'Clipboard must contain code, not line numbers or labels');
        assert.equal(await copy.getAttribute('data-state'), 'copied');
        assert.ok(await copy.locator('.copy-tick').isVisible());
        await figure.screenshot({path: path.join(qa, `${label}-code-copied-dark.png`)});
        await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new DOMException('Denied', 'NotAllowedError')); });
        await copy.click();
        await figure.getByRole('status').filter({hasText: '请选中代码后手动复制'}).waitFor();
        assert.equal(await copy.getAttribute('data-state'), null, 'Denied clipboard must not show success');
        await copy.getByText('复制', {exact: true}).waitFor();
        return {filtered: shown.length, total: original, clipboardVerified: true, reducedMotion: true};
      }));
    }
    for (const [label, viewport] of [['desktop', {width: 1440, height: 1000}], ['mobile', {width: 390, height: 844}]]) {
      await group(`${label}: real ${DURATION}-second native video plays, pauses, seeks and closes`, () => withPage(viewport, true, page => playback(page, true, label)));
    }
    await group('Bencho project deck: clicking, actual drag and keyboard arrows update the real links', () => withPage({width: 1440, height: 1000}, true, async page => {
      await page.emulateMedia({reducedMotion: 'no-preference'});
      await visit(page, '/about/');
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const deck = page.locator('#field-deck');
      const front = deck.locator('.csw-card[data-front]');
      const open = deck.locator('.field-deck-open');
      const state = (href) => page.waitForFunction(href => document.querySelector('.field-deck-open')?.getAttribute('href') === href, href);
      await state('/projects/ruikang/');
      assert.equal(await front.evaluate(card => getComputedStyle(card).transitionDuration), '0.6s');
      await front.click();
      await state('/projects/pharmacy/');
      await front.evaluate(card => Promise.all(card.getAnimations().map(animation => animation.finished)));
      const rect = await front.boundingBox();
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
      await page.mouse.down();
      const start = await front.evaluate(card => card.style.transform);
      await page.mouse.move(rect.x + rect.width / 2 + 92, rect.y + rect.height / 2 + 12, {steps: 6});
      const dragged = await front.evaluate(card => card.style.transform);
      await page.mouse.up();
      assert.notEqual(dragged, start, 'Front card must follow the pointer before changing projects');
      await state('/projects/yolov5/');
      const next = deck.getByRole('button', {name: '下一张项目卡', exact: true});
      await next.focus();
      await page.keyboard.press('Enter');
      await state('/projects/iscc/');
      assert.ok(await next.evaluate(el => el === document.activeElement));
      await next.press('Space');
      await state('/projects/ruikang/');
      await deck.getByRole('button', {name: '上一张项目卡'}).click();
      await state('/projects/iscc/');
      await page.emulateMedia({reducedMotion: 'reduce'});
      assert.equal(await front.evaluate(card => getComputedStyle(card).transitionDuration), '0s');
      await noOverflow(page, 'About during normal and reduced-motion interaction');
      await open.click();
      await page.waitForURL('**/projects/iscc/');
      assert.deepEqual(errors, []);
      return {pointerDrag: dragged, keyboard: true, reducedMotion: true};
    }));
    await group('Bencho project deck: touch swipe changes card, vertical gesture scrolls, 320px no-JS keeps all links', async () => {
      const touch = await withPage({width: 390, height: 844}, true, async page => {
        await visit(page, '/about/');
        await page.locator('.about-hero-actions .button').tap();
        const deck = page.locator('#field-deck');
        const front = deck.locator('.csw-card[data-front]');
        const href = () => deck.locator('.field-deck-open').getAttribute('href');
        await front.scrollIntoViewIfNeeded();
        const cdp = await page.context().newCDPSession(page);
        async function swipe(dx, dy) {
          const rect = await front.boundingBox();
          const x = Math.round(rect.x + rect.width / 2), y = Math.round(rect.y + rect.height / 2);
          await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
          for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: Math.round(x + dx * i / 8), y: Math.round(y + dy * i / 8)}]});
          await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
        }
        await swipe(92, -4);
        assert.equal(await href(), '/projects/pharmacy/');
        const y = await page.evaluate(() => scrollY);
        await swipe(0, -110);
        await page.waitForFunction(y => scrollY > y + 25, y);
        assert.equal(await href(), '/projects/pharmacy/');
        await noOverflow(page, 'About touch viewport');
        await visit(page, '/about/');
        await page.locator('[data-theme-toggle]').click();
        await stableDarkTheme(page);
        await page.locator('.about-hero-actions .button').click();
        await page.screenshot({path: path.join(qa, 'mobile-about-deck-dark.png')});
        await page.locator('[data-theme-toggle]').click();
        await front.scrollIntoViewIfNeeded();
        await page.screenshot({path: path.join(qa, 'mobile-about-deck-light.png')});
        return {horizontal: true, verticalScroll: true};
      });
      const fallback = await withPage({width: 320, height: 800}, false, async page => {
        await visit(page, '/about/');
        const links = page.locator('.field-deck-fallback a');
        assert.equal(await links.count(), Object.keys(projectImages).length);
        for (const link of await links.all()) {
          assert.ok(await link.isVisible());
          assert.equal((await page.request.get(base + await link.getAttribute('href'))).status(), 200);
        }
        await noOverflow(page, '320px without JS');
        return true;
      });
      return {touch, fallback};
    });
    await group('No application JavaScript: native details and real video play / pause / close remain usable', () => withPage({width: 1440, height: 1000}, false, page => playback(page, false, 'desktop-no-js')));
    for (const width of [1440, 390]) {
      const viewport = {width, height: width === 390 ? 844 : 1000};
      await group(`${width}px: reading map, article navigation, early stop, quiz, stamps and ticket`, () => withPage(viewport, true, async page => {
        await visit(page, '/');
        const at = selector => page.locator('#reading-map').locator(selector);
        const press = selector => width === 390 ? at(selector).tap() : at(selector).click();
        const parked = () => at('.vehicle').evaluate(car => {
          const box = car.getBoundingClientRect();
          const sign = document.querySelector('.stop[aria-pressed=true] .sign').getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && Math.abs(box.left + box.width/2 - sign.left - sign.width/2) < 2;
        });
        assert.equal(await at('.stamps .earned').count(), 1);
        await press('#prev');
        assert.match(await at('#where').innerText(), /工位/);
        assert.equal(await at('.car').evaluate(el => el.getAnimations().length), 0, 'Reduced motion must skip the ride');
        assert.ok(await parked());
        await page.emulateMedia({reducedMotion: 'no-preference'});
        await press('#tour');
        assert.equal(await at('.car').evaluate(el => el.getAnimations().length), 1);
        await press('#tour');
        assert.equal(await at('#tour span').innerText(), '跑一圈');
        assert.ok(await parked(), 'Stopping mid-ride must align the map and car immediately');
        await page.emulateMedia({reducedMotion: 'reduce'});
        await press('.vehicle');
        assert.match(await at('#where').innerText(), /药房/);
        const url = await at('.read').getAttribute('href');
        await press('#ask');
        await press('#answers button:first-child');
        assert.equal(await at('#answers [data-mark=correct]').count(), 1);
        assert.equal((await at('#source').getAttribute('href')).split('#')[0], url);
        await page.keyboard.press('Escape');
        assert.equal(await at('#letter').isVisible(), false);
        await press('#next');
        assert.equal(await at('.stamps .earned').count(), 4);
        await press('#claim');
        assert.equal(await at('#serial').innerText(), 'No. JN-1423');
        await press('#flip');
        assert.equal(await at('#kept button').count(), 4);
        await press('#kept button:nth-of-type(3)');
        assert.equal(await at('.read').getAttribute('href'), url);
        assert.equal(await at('#ticket').isVisible(), false);
        // The article's next-stop action must not turn into a same-stop story switch.
        await press('#other');
        assert.match(await at('#where').innerText(), /药房/);
        const otherUrl = await at('.read').getAttribute('href');
        assert.notEqual(otherUrl, url);
        for (const name of ['赛场', '工位', '温室', '药房']) {
          assert.equal(await at('.action #next-stop').innerText(), '下一站');
          await press('.action #next-stop');
          assert.ok((await at('#where').innerText()).includes(name));
          assert.equal(await at('#other').isVisible(), name !== '温室');
        }
        assert.equal(await at('.read').getAttribute('href'), otherUrl, 'Returning restores the selected article');
        await press('.lucky');
        assert.notEqual(await at('.read').getAttribute('href'), otherUrl);
        await noOverflow(page, `Reading map at ${width}px`);
        return {width, stamps: 4, parked: true};
      }));
    }
    await group('Reading map allows native vertical touch scroll', () => withPage({width: 390, height: 844}, true, async page => {
      await visit(page, '/');
      const rect = await page.locator('#atlas').boundingBox();
      const x = Math.round(rect.x + rect.width * .76), y = Math.round(rect.y + rect.height * .68);
      const cdp = await page.context().newCDPSession(page);
      const start = await page.evaluate(() => scrollY);
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x, y: y - i * 13}]});
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
      await page.waitForFunction(start => scrollY > start + 25, start);
      await noOverflow(page, 'Home after touch and scroll');
      return true;
    }));
    await group('No JavaScript: reading map offers the original notes without inert controls', () => withPage({width: 390, height: 844}, false, async page => {
      await visit(page, '/');
      assert.equal(await page.locator('#reading-map button:visible').count(), 0);
      assert.equal(await page.locator('#reading-map .read').isVisible(), true);
      await page.locator('#pass summary').click();
      const notes = page.locator('#pass a:visible');
      assert.equal(await notes.count(), 10);
      const href = await notes.last().getAttribute('href');
      await notes.last().click();
      assert.equal(new URL(page.url()).pathname, new URL(href, base).pathname);
      return true;
    }));
    await group('Bencho chapter strip follows actual reading, preserves mobile disclosure and no-JS links', async () => {
      const route = '/2026/11/25/ai-use-experience-2026/';
      const desktop = await withPage({width: 1440, height: 1000}, true, async page => {
        await page.emulateMedia({reducedMotion: 'no-preference'});
        await visit(page, route);
        const meter = page.locator('.toc-meter');
        const chapters = page.locator('.prose [data-field-section]');
        const ids = await chapters.evaluateAll(items => items.map(el => el.id));
        assert.equal(await meter.locator('.toc-meter-step').count(), ids.length);
        assert.equal(await meter.getAttribute('data-chapter'), '-1');
        const go = (index, fraction) => page.evaluate(({ids, index, fraction}) => {
          const a = document.getElementById(ids[index]).getBoundingClientRect().top;
          const b = document.getElementById(ids[index + 1]).getBoundingClientRect().top;
          scrollBy({top: a + (b - a) * fraction - innerHeight * .35, behavior: 'instant'});
        }, {ids, index, fraction});
        await go(1, .42);
        await page.waitForFunction(() => document.querySelector('.toc-meter').dataset.chapter === '1');
        assert.equal(await meter.locator('[data-state="past"]').count(), 1);
        const fill = await meter.locator('[data-state="current"]').evaluate(el => Number(el.style.getPropertyValue('--chapter-fill')));
        assert.ok(Math.abs(fill - .42) < .02, `Actual chapter position: ${fill}`);
        await noOverflow(page, 'Reading with chapter progress');
        await page.screenshot({path: path.join(qa, 'desktop-article-chapters.png')});
        await go(0, .25);
        await page.waitForFunction(() => document.querySelector('.toc-meter').dataset.chapter === '0');
        assert.equal(await meter.locator('[data-state="past"]').count(), 0);
        return ids.length;
      });
      const mobile = await withPage({width: 390, height: 844}, true, async page => {
        await visit(page, route);
        const details = page.locator('.toc details');
        assert.equal(await details.evaluate(el => el.open), false);
        await details.locator('summary').scrollIntoViewIfNeeded();
        await page.screenshot({path: path.join(qa, 'mobile-article-chapters.png')});
        await details.locator('summary').tap();
        const link = details.locator('.toc-level-2').nth(2);
        const hash = await link.getAttribute('href');
        await link.tap();
        await page.waitForFunction(hash => decodeURIComponent(location.hash) === decodeURIComponent(hash), hash);
        assert.equal(await details.evaluate(el => el.open), false);
        const meter = page.locator('.toc-meter[data-docked]');
        await meter.waitFor({state: 'visible'});
        assert.equal(await meter.getAttribute('data-chapter'), '2');
        assert.equal(await meter.locator('[data-state="past"]').count(), 2);
        await noOverflow(page, 'Mobile chapter jump');
        await page.screenshot({path: path.join(qa, 'mobile-article-chapters-docked.png')});
        await page.evaluate(() => scrollTo({top: 0, behavior: 'instant'}));
        await meter.waitFor({state: 'hidden'});
        return true;
      });
      const noJs = await withPage({width: 390, height: 844}, false, async page => {
        await visit(page, route);
        assert.equal(await page.locator('.toc-meter').isVisible(), false);
        assert.ok(await page.locator('.toc-level-2').first().isVisible());
        return true;
      });
      return {desktopChapters: desktop, mobile, noJs};
    });
    await group('Bencho Image Accordion: elastic hover, named keyboard controls and real chooser links', () => withPage({width: 1440, height: 1000}, true, async page => {
      await page.emulateMedia({reducedMotion: 'no-preference'});
      await visit(page, '/projects/');
      const picker = page.locator('.project-picker');
      const frames = picker.locator('.project-picker-frame');
      const choices = picker.getByRole('button');
      const pharmacy = frames.nth(1);
      const pharmacyChoice = picker.getByRole('button', {name: '智慧药房', exact: true});
      const link = picker.locator('[data-picker-link]');
      assert.equal(await frames.count(), 4);
      assert.equal(await choices.count(), 4, 'Only the named controls are focusable');
      const visibleChoice = picker.locator('.project-picker-choice[data-preview]');
      const choiceBackground = choice => choice.evaluate(button => getComputedStyle(button).backgroundColor);
      const pinned = choices.first();
      const highlight = await choiceBackground(pinned);
      assert.equal(await link.getAttribute('href'), '/projects/ruikang/');
      const before = (await pharmacy.boundingBox()).width;
      await pharmacy.hover();
      assert.equal(await visibleChoice.count(), 1, 'Exactly one project name follows the expanded preview');
      assert.equal(await visibleChoice.getAttribute('data-project-href'), '/projects/pharmacy/');
      assert.equal(await choiceBackground(pharmacyChoice), highlight, 'Hover moves the visible highlight without a click');
      assert.notEqual(await choiceBackground(pinned), highlight, 'The old project is no longer visibly highlighted');
      assert.equal(await picker.locator('[data-picker-title]').innerText(), '智慧药房双车系统');
      await page.waitForFunction(() => {
        const frame = document.querySelectorAll('.project-picker-frame')[1];
        return Number(frame.style.flexGrow) > 1.2 && Number(frame.style.flexGrow) < 3.3;
      });
      await page.waitForFunction(() => Number(document.querySelectorAll('.project-picker-frame')[1].style.flexGrow) > 3.79);
      assert.ok((await pharmacy.boundingBox()).width > before * 1.7);
      assert.equal(await pharmacyChoice.getAttribute('aria-pressed'), 'false', 'Hover previews, but does not commit the selection');
      assert.equal(await link.getAttribute('href'), '/projects/pharmacy/');
      await fullProjectCover(pharmacy);
      await link.hover();
      assert.equal(await visibleChoice.getAttribute('data-project-href'), '/projects/pharmacy/', 'The preview stays while moving to its link');
      assert.equal(await link.getAttribute('href'), '/projects/pharmacy/');
      await picker.screenshot({path: path.join(qa, 'desktop-project-hover-index-sync.png')});
      await page.keyboard.press('Escape');
      assert.equal(await visibleChoice.getAttribute('data-project-href'), '/projects/ruikang/');
      assert.equal(await link.getAttribute('href'), '/projects/ruikang/');
      await choices.first().focus();
      await page.keyboard.press('Tab');
      assert.equal(await pharmacyChoice.evaluate(el => el === document.activeElement), true);
      assert.equal(await link.getAttribute('href'), '/projects/ruikang/', 'Moving focus does not change the selection');
      await page.keyboard.press('Space');
      assert.equal(await pharmacyChoice.getAttribute('aria-pressed'), 'true');
      assert.equal(await link.getAttribute('href'), '/projects/pharmacy/');
      await page.mouse.move(0, 0);
      await page.locator('[data-theme-toggle]').click();
      await stableDarkTheme(page);
      const iscc = frames.last();
      await iscc.hover();
      await page.waitForFunction(() => Number(document.querySelector('.project-picker-frame:last-child').style.flexGrow) === 3.808);
      const expanded = await fullProjectCover(iscc);
      assert.ok(expanded.artworkWidth / expanded.boxWidth >= .8, 'Wide desktop preview should use most of its card');
      assert.equal(await pharmacy.locator('img').evaluate(el => getComputedStyle(el).objectFit), 'cover');
      await picker.screenshot({path: path.join(qa, 'desktop-project-cover-iscc-expanded.png')});
      assert.equal(await visibleChoice.getAttribute('data-project-href'), '/projects/iscc/');
      await page.mouse.move(0, 0);
      assert.equal(await visibleChoice.getAttribute('data-project-href'), '/projects/pharmacy/', 'Leaving the picker restores the clicked project');
      await noOverflow(page, 'Desktop project chooser in dark');
      await page.screenshot({path: path.join(qa, 'desktop-projects-dark.png')});
      await choices.last().focus();
      await page.keyboard.press('Tab');
      assert.equal(await link.evaluate(el => el === document.activeElement), true);
      assert.equal(await link.getAttribute('href'), '/projects/pharmacy/');
      await page.keyboard.press('Enter');
      await page.waitForURL('**/projects/pharmacy/');
      return {hoverWidthBefore: before, keyboardSelection: true};
    }));
    await group('Bencho project chooser works by tap, reduces motion, and leaves a no-JS project index', async () => {
      const touch = await withPage({width: 390, height: 844}, true, async page => {
        await visit(page, '/projects/');
        const choice = page.getByRole('button', {name: '智慧农业视觉', exact: true});
        const link = page.locator('[data-picker-link]');
        const frames = page.locator('.project-picker-frame');
        assert.ok((await frames.nth(2).boundingBox()).width >= 44, 'Compact nonactive cover is a comfortable tap target');
        assert.ok((await choice.boundingBox()).height >= 44, 'Named selection is a comfortable tap target');
        await fullProjectCover(frames.first());
        await frames.nth(1).tap();
        await fullProjectCover(frames.nth(1));
        await frames.last().tap();
        assert.equal(await page.getByRole('button', {name: 'ISCC 微型工厂', exact: true}).getAttribute('aria-pressed'), 'true', 'Tapping a photo also selects the matching index tab');
        await fullProjectCover(frames.last());
        await page.locator('.project-picker').screenshot({path: path.join(qa, 'mobile-project-cover-iscc-expanded.png')});
        await choice.tap();
        await fullProjectCover(frames.nth(2));
        assert.equal(await choice.getAttribute('aria-pressed'), 'true');
        assert.equal(await choice.getAttribute('data-preview'), '');
        assert.equal(await frames.nth(2).evaluate(el => Number(el.style.flexGrow)), 3.808);
        assert.match(await page.locator('[data-picker-title]').innerText(), /智慧农业/);
        assert.equal(await link.getAttribute('href'), '/projects/yolov5/');
        await page.locator('[data-theme-toggle]').tap();
        await stableDarkTheme(page);
        await noOverflow(page, 'Mobile project chooser in dark');
        await page.screenshot({path: path.join(qa, 'mobile-projects-dark.png')});
        await link.tap();
        await page.waitForURL('**/projects/yolov5/');
        return true;
      });
      const fallback = await withPage({width: 320, height: 800}, false, async page => {
        await visit(page, '/projects/');
        assert.equal(await page.locator('.project-picker').isVisible(), false);
        assert.equal(await page.locator('.project-list-item .project-cover:visible').count(), 4);
        await noOverflow(page, 'No-JS project index');
        await visit(page, '/archives/');
        assert.ok(await page.locator('#result-count').isVisible());
        assert.equal(await page.locator('.archive-count-visual').isVisible(), false);
        await noOverflow(page, 'No-JS archive');
        return true;
      });
      return {touch, fallback};
    });
    await group('Project name index is readable and updates the full cover and archive link', async () => {
      const projects = [['睿抗侦察车', '睿抗智能侦察车', 'ruikang'], ['智慧药房', '智慧药房双车系统', 'pharmacy'],
        ['智慧农业视觉', '智慧农业 · YOLOv5 视觉训练', 'yolov5'], ['ISCC 微型工厂', 'ISCC 微型工厂', 'iscc']];
      const widths = [320, 390, 820, 1101, 1440];
      for (const width of widths) await withPage({width, height: 844}, true, async page => {
        await visit(page, '/projects/');
        const index = page.getByRole('group', {name: '按项目名称选择预览', exact: true});
        const link = page.locator('[data-picker-link]');
        const frames = page.locator('.project-picker-frame');
        const captionPosition = () => page.evaluate(() => ['[data-picker-link]', '.project-index'].map(selector =>
          Math.round(document.querySelector(selector).getBoundingClientRect().top + scrollY)));
        const start = await captionPosition();
        assert.equal(await index.getByRole('button').count(), 4);
        for (const [i, [short, title, id]] of projects.entries()) {
          const choice = index.getByRole('button', {name: short, exact: true});
          const box = await choice.boundingBox();
          assert.ok(box.x >= 0 && box.x + box.width <= width && box.width >= 44 && box.height >= 44);
          assert.equal(await choice.evaluate(el => el.scrollWidth <= el.clientWidth), true);
          await choice.click();
          assert.equal(await link.getAttribute('href'), `/projects/${id}/`);
          assert.equal(await page.locator('[data-picker-title]').innerText(), title);
          const item = page.locator(`#project-${id}`);
          assert.equal(await page.locator('[data-picker-role]').innerText(), await item.locator('.project-role').innerText());
          assert.equal(await page.locator('.project-picker-caption .project-prize').textContent(), await item.locator('.project-prize').textContent());
          assert.deepEqual(await captionPosition(), start, `${width}px: selecting ${id} must not shift the action or index`);
          assert.equal(await index.locator('[aria-pressed="true"]').count(), 1);
          assert.equal(await choice.getAttribute('aria-pressed'), 'true');
          await fullProjectCover(frames.nth(i));
        }
        await noOverflow(page, `Named project selection at ${width}px`);
        const linkBox = await link.boundingBox();
        assert.ok(linkBox.y + linkBox.height < 844, 'Archive action stays above the fold');
        await page.screenshot({path: path.join(qa, `named-project-picker-${width}.png`)});
      });
      return {projectChoices: projects.length, widths};
    });
    await group('Bencho Rolling Counter rolls actual filter results, and rapid changes settle on the latest count', () => withPage({width: 1440, height: 1000}, true, async page => {
      await page.emulateMedia({reducedMotion: 'no-preference'});
      await visit(page, '/archives/');
      const read = async () => page.locator('#result-count').innerText();
      const all = await read();
      const rolling = page.locator('.archive-count-visual');
      assert.equal(await rolling.getAttribute('aria-hidden'), 'true');
      const category = page.getByRole('button', {name: '成长记录', exact: true});
      const reset = page.getByRole('button', {name: '全部', exact: true});
      await category.click();
      const filtered = await page.locator('[data-note]:visible').count();
      assert.equal(await read(), `${filtered} 篇记录`);
      await page.waitForFunction(() => /translateY\(-[\d]+\.[\d]+em\)/.test(document.querySelector('.archive-digit-strip').style.transform));
      await reset.click();
      await category.click();
      await reset.click();
      await page.waitForFunction(total => {
        const places = total.match(/^\d+/)[0].split('');
        const strips = [...document.querySelectorAll('.archive-digit-strip')];
        return strips.length === places.length && strips.every((strip, i) => strip.style.transform === `translateY(${-Number(places[i])}em)`);
      }, all);
      assert.equal(await read(), all);
      return {all, filtered};
    }));
    await group('Home feature spread keeps images whole, ink readable and links native', async () => {
      const scopes = [[320, false, false], [390, false, true], [390, true, true], [900, false, true], [1440, false, true], [1440, true, true]];
      const evidence = [];
      for (const [width, dark, js] of scopes) await withPage({width, height: 950}, js, async page => {
        await visit(page, '/');
        if (dark) { await page.locator('[data-theme-toggle]').click(); await stableDarkTheme(page); }
        const spread = page.locator('.home-feature-spread');
        const art = spread.locator('.project-cover img');
        await art.evaluate(async img => { img.loading = 'eager'; await img.decode(); });
        const artwork = await art.evaluate(img => {
          const box = img.getBoundingClientRect();
          return {src: new URL(img.currentSrc).pathname, fit: getComputedStyle(img).objectFit,
            ratioError: Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight)};
        });
        assert.equal(artwork.src, width <= 760 ? projectImages.ruikang : '/img/fieldnotes/project-banner-ac71989ce5.webp');
        assert.equal(artwork.fit, 'contain');
        assert.ok(artwork.ratioError < .02, 'Responsive art should use its original aspect ratio');
        assert.equal(await spread.locator('.result-ticket').innerText(), '全国总决赛一等奖');
        assert.equal(await spread.getByRole('link', {name:'项目档案 ↗', exact:true}).getAttribute('href'), '/projects/ruikang/');
        assert.match(await spread.getByRole('link', {name:'阅读复盘', exact:false}).getAttribute('href'), /睿抗赛94分复盘/);
        await noOverflow(page, `Home spread at ${width}px`);
        const contrast = await spread.evaluate(el => {
          const luma = color => color.match(/\d+/g).slice(0, 3).map(i => Number(i)/255)
            .map(i => i <= .04045 ? i/12.92 : ((i+.055)/1.055)**2.4).reduce((sum, n, i) => sum+n*[.2126,.7152,.0722][i], 0);
          const ground = luma(getComputedStyle(el).backgroundColor);
          return [...el.querySelectorAll('h2,h3,p,.eyebrow,.result-ticket,.role-line,.role-line>span,.result-strip a,.text-link')].map(item => {
            const ink = luma(getComputedStyle(item).color);
            return (Math.max(ground,ink)+.05)/(Math.min(ground,ink)+.05);
          });
        });
        assert.ok(Math.min(...contrast) >= 4.5, `Lowest text contrast at ${width}px: ${Math.min(...contrast)}`);
        await spread.evaluate(el => scrollBy({top: el.getBoundingClientRect().top - document.querySelector('.site-header').offsetHeight - 16, behavior: 'instant'}));
        await page.screenshot({path: path.join(qa, `home-spread-${width}-${dark?'dark':'light'}.png`)});
        evidence.push({width,dark,js,asset:artwork.src,minimumContrast: Math.min(...contrast)});
      });
      return evidence;
    });
    await group('Resource downloads stay in view on mobile and retain the desktop ledger', async () => {
      const desktop = await withPage({width: 1440, height: 900}, true, async page => {
        await visit(page, '/downloads/');
        assert.equal(await page.getByRole('columnheader').count(), 6);
        assert.equal(await page.locator('.resource-cards').isVisible(), false);
        await noOverflow(page, 'Desktop resource ledger');
        await page.screenshot({path: path.join(qa, 'desktop-resource-ledger.png')});
        return page.locator('.resource-table .resource-action').evaluateAll(links => links.map(link => link.getAttribute('href')));
      });
      assert.equal(desktop.length, 5);
      for (const width of [320, 390]) await withPage({width, height: 844}, width !== 320, async page => {
        await visit(page, '/downloads/');
        assert.equal(await page.getByRole('table').count(), 0, 'Hidden desktop table must not be in the mobile accessibility tree');
        const list = page.getByRole('list', {name: '公开资源'});
        const actions = list.locator('.resource-action');
        assert.deepEqual(await actions.evaluateAll(links => links.map(link => link.getAttribute('href'))), desktop);
        assert.equal(await list.locator('.resource-card-source a').count(), desktop.length);
        assert.deepEqual(await list.locator('code').allTextContents(), desktop);
        for (const link of await actions.all()) {
          const bounds = await link.boundingBox();
          assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width, 'Every action fits without horizontal scroll');
          assert.ok(bounds.height >= 44, 'Resource action retains a full touch target');
        }
        const training = list.getByRole('link', {name: '下载文件：train.py', exact: true});
        assert.deepEqual(await actions.last().evaluate(el => [el.target, el.rel]), ['_blank', 'noopener']);
        await noOverflow(page, `Mobile ${width}px resource index`);
        await page.screenshot({path: path.join(qa, `mobile-${width}-resource-cards.png`)});
        await training.focus();
        await page.keyboard.press('Tab');
        assert.ok(await list.locator('.resource-card-source a').first().evaluate(el => el === document.activeElement), 'The next focus stop is the source article of the same resource');
        if (width === 390) {
          const [download] = await Promise.all([page.waitForEvent('download'), training.tap()]);
          assert.equal(download.suggestedFilename(), 'train.py');
          assert.equal(await download.failure(), null);
        }
      });
      return {resources: desktop.length, mobileWidths: [320, 390]};
    });
    await group('Four project covers decode; three renewed images match detail Open Graph images', () => withPage({width: 1440, height: 1000}, true, async page => {
      await visit(page, '/projects/');
      assert.equal(await page.locator('.project-list-item').count(), 4);
      for (const [id, src] of Object.entries(projectImages)) await image(page, `#project-${id} .project-cover img`, src);
      await noOverflow(page, 'Project index');
      for (const [id, src] of Object.entries(projectImages)) {
        await visit(page, `/projects/${id}/`);
        await image(page, '.project-detail-cover img', src);
        if (id !== 'ruikang') {
          for (const selector of ['meta[property="og:image"]']) {
            const url = await page.locator(selector).getAttribute('content');
            assert.equal(new URL(url).pathname, src, `${id}: detail image and share image must use the same renewed artwork`);
            assert.equal((await page.request.get(base + new URL(url).pathname)).status(), 200);
          }
        }
        await noOverflow(page, `Project ${id}`);
      }
      return projectImages;
    }));
    await group('All source article routes and real covers still load; protected group-photo SHA unchanged', () => withPage({width: 1440, height: 1000}, true, async page => {
      const articles = fs.readdirSync(path.join(repo, 'source/_posts')).filter(name => name.endsWith('.md')).map(filename => {
        const text = fs.readFileSync(path.join(repo, 'source/_posts', filename), 'utf8');
        const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
        assert.ok(front, `${filename}: missing front matter`);
        const date = /^date:\s*(\d{4})-(\d{2})-(\d{2})/m.exec(front);
        const cover = /^cover:\s*(\S+)/m.exec(front)?.[1];
        assert.ok(date && cover, `${filename}: expected current permalink date and cover`);
        return {route: '/' + date.slice(1).join('/') + '/' + path.basename(filename, '.md') + '/', cover};
      });
      assert.ok(articles.length > 0, 'No source articles found');
      for (const article of articles) {
        await visit(page, article.route);
        assert.equal(await page.locator('.article-heading h1').count(), 1);
        await image(page, '.article-cover', article.cover);
        assert.equal(new URL(await page.locator('meta[property="og:image"]').getAttribute('content')).pathname, article.cover);
        await noOverflow(page, article.route);
      }
      assert.equal(sha(sourceBytes(photo)), photoSha, 'Protected original group photo changed');
      assert.equal(sha(generatedBytes(photo)), photoSha, 'Protected generated group photo changed');
      const response = await page.request.get(base + photo); assert.equal(response.status(), 200);
      assert.equal(sha(await response.body()), photoSha, 'Protected served group photo changed');
      return {routes: articles.map(a => a.route), protectedPhotoSha256: photoSha};
    }));
  } finally {
    await browser?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.writeFileSync(path.join(qa, 'result.json'), JSON.stringify(report, null, 2) + '\n');
  }
  const failed = report.groups.filter(group => !group.passed);
  console.log(`Design fidelity regression: ${report.groups.length - failed.length}/${report.groups.length} groups passed. Evidence: ${qa}`);
  console.log('This checks real layout, assets, fonts, cache digests, video interaction, navigation and preservation; manual reference-image review is still required.');
  if (failed.length) process.exitCode = 1;
}
