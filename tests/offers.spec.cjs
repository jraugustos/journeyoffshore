const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.TEST_BASE_URL,
  password = process.env.TEST_PROJECT_PASSWORD;
if (!base || !password) throw Error('Use uma instância isolada.');
(async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'offshore-offers-qa-'));
  const browser = await chromium.launch({
    channel: process.env.OFFSHORE_BROWSER_CHANNEL || 'chrome',
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage(),
    api = context.request,
    errors = [];
  let initial;
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(12000);
  const popup = page.locator('.oj-field-popover'),
    dialog = page.locator('dialog.oj-dialog'),
    bands = page.locator('.oj-offer.is-set');
  const saved = () =>
    page.getByTestId('save-status').filter({ hasText: 'Todas as alterações salvas' }).waitFor();
  const state = async () => (await api.get(base + '/api/workspace')).json();
  const load = async (data) => {
    const response = await api.post(base + '/api/import', {
      headers: { Origin: base },
      data: { revision: (await state()).revision, data },
    });
    assert.equal(response.status(), 200, await response.text());
  };
  const names = () => bands.allInnerTexts();
  const open = async (target) => {
    await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(150);
    await target.click();
    await popup.waitFor();
  };
  const dismiss = async () => {
    await saved();
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'hidden' });
  };
  const define = (step) =>
    page.getByRole('button', { name: 'Definir produto / serviço de ' + step, exact: true });
  const shot = (name) => page.screenshot({ path: path.join(output, name + '.png') });
  const check = async (name, action) => {
    await action();
    console.log('PASS ' + name);
  };
  const banking = async () =>
    (await state()).data.boards
      .find((board) => board.id === 'banking')
      .cases.find((item) => item.isDefault).steps;
  try {
    await page.goto(base);
    await page.getByLabel('Senha', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Login', exact: true }).click();
    await saved();
    initial = (await state()).data;
    const steps = await banking();
    const [a, b, c, d, e] = steps.map((step) => step.name);
    await page
      .locator('.bp-nav-children')
      .getByRole('button', { name: /^Banking/ })
      .click();

    await check('Uma faixa abrange três etapas e outra as duas seguintes', async () => {
      await open(define(a));
      await popup.getByLabel('Wire Transfer').check();
      await popup.getByLabel(b, { exact: true }).check();
      await popup.getByLabel(c, { exact: true }).check();
      await shot('popup');
      await dismiss();
      await open(define(d));
      await popup.getByLabel('Buscar em Produto / serviço').fill('Zelle QA');
      await popup.getByRole('button', { name: /Cadastrar “Zelle QA”/ }).click();
      await popup.getByLabel(e, { exact: true }).check();
      await dismiss();
      assert.deepEqual(await names(), ['Wire Transfer', 'Zelle QA']);
      const band = await bands.first().boundingBox();
      const first = await page
        .locator(`.oj-step[data-structure-id="${steps[0].uid}"]`)
        .boundingBox();
      const third = await page
        .locator(`.oj-step[data-structure-id="${steps[2].uid}"]`)
        .boundingBox();
      assert.ok(Math.abs(band.x - first.x) < 2);
      assert.ok(Math.abs(band.x + band.width - third.x - third.width) < 2);
      assert.ok(band.y + band.height <= first.y + 2);
      await shot('frente-desktop');
    });

    await check('Trocar o produto vale para toda a faixa e o vínculo persiste', async () => {
      await open(bands.first().getByRole('button'));
      await popup.getByLabel('ACH', { exact: true }).check();
      await dismiss();
      await page.reload();
      await saved();
      const ids = (await banking()).map((step) => step.offerId);
      assert.equal(new Set(ids.slice(0, 3)).size, 1);
      assert.notEqual(ids[0], ids[3]);
      await page
        .locator('.bp-nav-children')
        .getByRole('button', { name: /^Banking/ })
        .click();
      assert.deepEqual(await names(), ['ACH', 'Zelle QA']);
    });

    await check('Reordenar divide a faixa sem perder o vínculo', async () => {
      await page.getByRole('button', { name: `Mover ${c} para depois`, exact: true }).click();
      await saved();
      assert.deepEqual(await names(), ['ACH', 'Zelle QA', 'ACH', 'Zelle QA']);
      await page.getByRole('button', { name: `Mover ${c} para antes`, exact: true }).click();
      await saved();
      assert.deepEqual(await names(), ['ACH', 'Zelle QA']);
    });

    await check('O filtro de perfil estreita a faixa e preserva a etapa oculta', async () => {
      const { data } = await state();
      data.boards
        .find((board) => board.id === 'banking')
        .cases.find((item) => item.isDefault).steps[1].profileUse = { 'US Person': 'Não usa' };
      await load(data);
      await page.reload();
      await saved();
      await page
        .locator('.bp-nav-children')
        .getByRole('button', { name: /^Banking/ })
        .click();
      await page.getByRole('combobox', { name: /^Perfil/ }).selectOption('US Person');
      assert.deepEqual(await names(), ['ACH', 'Zelle QA']);
      await open(bands.first().getByRole('button'));
      await popup.getByLabel('Wire Transfer').check();
      await dismiss();
      await page.getByRole('combobox', { name: /^Perfil/ }).selectOption('all');
      assert.deepEqual(await names(), ['Wire Transfer', 'Zelle QA']);
    });

    await check('Editor da etapa muda só aquela etapa', async () => {
      await page.locator(`[data-structure-id="${steps[2].uid}"] .oj-step-name`).click();
      await dialog.getByRole('combobox', { name: 'Produto / serviço' }).click();
      await popup.getByLabel('Sem produto / serviço').click();
      await saved();
      await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();
      assert.equal(await define(c).count(), 1);
      assert.equal((await banking()).filter((step) => step.offerId).length, 4);
    });

    await check('Visão geral e celular mostram a linha sem estourar a página', async () => {
      await page
        .locator('.sidebar')
        .getByRole('button', { name: 'Visão geral', exact: true })
        .click();
      assert.deepEqual(await names(), ['Wire Transfer', 'Zelle QA']);
      assert.equal(await page.getByText(/contexto ?\/ ?produto/i).count(), 0);
      await bands.first().scrollIntoViewIfNeeded();
      await shot('visao-geral');
      await page.setViewportSize({ width: 390, height: 844 });
      await bands.first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await shot('celular');
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      );
      await page.setViewportSize({ width: 1440, height: 1000 });
    });

    await check('Excluir o produto avisa o impacto e mantém as etapas', async () => {
      await page
        .locator('.bp-nav-children')
        .getByRole('button', { name: /^Banking/ })
        .click();
      await page
        .getByRole('button', { name: /Oferta e recorte/ })
        .first()
        .click();
      let text = '';
      page.once('dialog', (event) => {
        text = event.message();
        void event.accept();
      });
      await page.getByRole('button', { name: 'Excluir Zelle QA', exact: true }).click();
      await saved();
      assert.match(text, /2 etapas vinculadas continuam/);
      const after = await banking();
      assert.equal(after.length, steps.length);
      assert.equal(after.filter((step) => step.offerId).length, 2);
    });
    assert.deepEqual(errors, []);
    console.log('Evidências: ' + output);
  } finally {
    if (initial) await load(initial);
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
