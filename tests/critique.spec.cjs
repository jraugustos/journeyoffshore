const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.TEST_BASE_URL,
  password = process.env.TEST_PROJECT_PASSWORD;
if (!base || !password) throw Error('Use uma instância isolada.');
(async () => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), 'offshore-critique-qa-'));
  const browser = await chromium.launch({
    channel: process.env.OFFSHORE_BROWSER_CHANNEL || 'chrome',
    headless: true,
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage(),
    api = context.request,
    errors = [],
    results = [];
  let initial;
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(12000);
  const dialog = page.locator('dialog.oj-dialog'),
    popup = page.locator('.oj-field-popover');
  const saved = () =>
    page.getByTestId('save-status').filter({ hasText: 'Todas as alterações salvas' }).waitFor();
  const state = async () => (await api.get(base + '/api/workspace')).json();
  const nav = (name) => page.getByRole('button', { name, exact: true }).click();
  const sidebar = (name) =>
    page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
  const close = async () => {
    await saved();
    await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
  };
  const registry = async (tab) => {
    await nav('Cadastros e responsáveis');
    await page.locator('.oj-registry-tabs').getByRole('button', { name: tab, exact: true }).click();
  };
  const front = (name) =>
    page
      .locator('.bp-nav-children')
      .getByRole('button', { name: new RegExp('^' + name) })
      .click();
  const load = async (change) => {
    const current = await state(),
      data = structuredClone(current.data);
    change(data);
    const response = await api.post(base + '/api/import', {
      headers: { Origin: base },
      data: { revision: current.revision, data },
    });
    assert.equal(response.status(), 200, await response.text());
    await page.reload();
    await saved();
  };
  // A field popover closes when the page scrolls, so the target must be in place before the click.
  const openField = async (target) => {
    await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(150);
    await target.click();
  };
  const shot = (name) => page.screenshot({ path: path.join(output, name + '.png') });
  const check = async (name, action) => {
    await action();
    results.push({ name, result: 'passed' });
    console.log('PASS ' + name);
  };
  const standard = (data, id = 'banking') =>
    data.boards.find((board) => board.id === id).cases.find((item) => item.isDefault);
  try {
    await page.goto(base);
    await page.getByLabel('Senha', { exact: true }).fill(password);
    await nav('Login');
    await saved();
    initial = (await state()).data;

    await check('Wizard avança, volta, sai, retoma e não altera os dados', async () => {
      await page.getByLabel('Status da frente').selectOption('Em definição');
      const before = await state();
      await nav('Abrir guia');
      await dialog.getByText('Passo 1 de 7').waitFor();
      await shot('guide-desktop');
      await dialog.getByRole('button', { name: 'Avançar' }).click();
      await dialog.getByRole('button', { name: 'Avançar' }).click();
      await dialog.getByRole('button', { name: 'Voltar' }).click();
      await dialog.getByText('Passo 2 de 7').waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await page.getByLabel('Status da frente').inputValue(), 'Em definição');
      await front('Onboarding');
      await nav('Abrir guia');
      await dialog.getByText('Passo 2 de 7').waitFor();
      for (let i = 0; i < 5; i++) await dialog.getByRole('button', { name: 'Avançar' }).click();
      await dialog.getByRole('button', { name: 'Concluir' }).click();
      const after = await state();
      assert.equal(after.revision, before.revision);
      assert.deepEqual(after.data, before.data);
      await sidebar('Visão geral');
      await nav('Limpar filtros');
    });

    await check('Wizard preserva um preenchimento que ainda não foi gravado', async () => {
      await front('Onboarding');
      await page.route('**/api/workspace', (route) =>
        route.request().method() === 'PATCH' ? route.abort() : route.continue(),
      );
      await openField(page.getByRole('button', { name: 'Editar atendimento na etapa de KYC' }));
      await popup.getByLabel('Atendimento nesta etapa').fill('Texto em andamento');
      await page.keyboard.press('Escape');
      await nav('Abrir guia');
      await dialog.getByRole('button', { name: 'Avançar' }).click();
      await dialog.getByRole('button', { name: 'Sair do guia' }).click();
      await page.locator('.oj-lane').filter({ hasText: 'Texto em andamento' }).waitFor();
      await page.unroute('**/api/workspace');
      await saved();
      assert.equal(
        standard((await state()).data, 'onboarding').steps[0].support,
        'Texto em andamento',
      );
    });

    await check('Cada ator mostra o próprio canal e o ambíguo fica a definir', async () => {
      await load((data) => {
        data.actors.push({ id: 'qa-a', name: 'Cliente QA' }, { id: 'qa-b', name: 'Banker QA' });
        data.channels.push({ id: 'qa-x', name: 'App QA' }, { id: 'qa-y', name: 'CRM QA' });
        const step = standard(data, 'onboarding').steps[0];
        step.actorIds = ['qa-a', 'qa-b'];
        step.channelIds = ['qa-x', 'qa-y'];
        delete step.actorChannels;
      });
      await front('Onboarding');
      const cards = page.locator('.oj-actor-card');
      assert.equal(await cards.count(), 2);
      assert.equal(await cards.filter({ hasText: 'A definir' }).count(), 2);
      await openField(page.getByRole('button', { name: 'Editar ator de KYC' }));
      await openField(popup.getByRole('combobox', { name: 'Canais usados por Cliente QA' }));
      await page.getByRole('checkbox', { name: 'App QA' }).last().check();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await saved();
      assert.match(await cards.filter({ hasText: 'Cliente QA' }).innerText(), /App QA/);
      assert.doesNotMatch(await cards.filter({ hasText: 'Cliente QA' }).innerText(), /CRM QA/);
      assert.match(await cards.filter({ hasText: 'Banker QA' }).innerText(), /A definir/);
      await cards.first().scrollIntoViewIfNeeded();
      await shot('actor-channel-desktop');
      const step = standard((await state()).data, 'onboarding').steps[0];
      assert.deepEqual(step.actorChannels, [{ actorId: 'qa-a', channelIds: ['qa-x'] }]);
      assert.deepEqual(step.channelIds, ['qa-x', 'qa-y']);
    });

    await check('Dados orienta o nível macro e mantém o que já existia', async () => {
      await load((data) => {
        standard(data, 'onboarding').steps[0].dataRequirements = [
          { uid: 'qa-d', name: 'Nome e CPF', providerKind: '', providerId: '', note: '' },
        ];
      });
      await front('Onboarding');
      await page.getByText('Nível macro, sem listar atributos.').waitFor();
      await openField(page.getByRole('button', { name: 'Editar dados de KYC' }));
      await popup.getByText('Não liste atributos individuais').waitFor();
      assert.equal(
        await popup.getByLabel('Fonte ou conjunto de dados', { exact: true }).inputValue(),
        'Nome e CPF',
      );
      await page.keyboard.press('Escape');
      assert.equal(
        standard((await state()).data, 'onboarding').steps[0].dataRequirements[0].name,
        'Nome e CPF',
      );
    });

    await check('Suporte fica no contexto/produto e não vira ator', async () => {
      await sidebar('Visão geral');
      await openField(page.getByRole('button', { name: 'Suporte de Onboarding', exact: true }));
      await popup.getByText('1 registro de atendimento nas etapas').waitFor();
      await openField(popup.getByRole('combobox', { name: 'Canais de ajuda' }));
      await page.getByRole('checkbox', { name: 'App QA' }).last().check();
      await page.keyboard.press('Escape');
      await popup.getByLabel('Como pedir ajuda').fill('Chat no aplicativo');
      await page.keyboard.press('Escape');
      await saved();
      await page.reload();
      await saved();
      const cell = page.locator('.oj-product').filter({ hasText: 'Chat no aplicativo' });
      assert.equal(await cell.count(), 1);
      await cell.scrollIntoViewIfNeeded();
      await shot('support-desktop');
      const board = (await state()).data.boards.find((item) => item.id === 'onboarding');
      assert.deepEqual(board.contextSupport, { channelIds: ['qa-x'], note: 'Chat no aplicativo' });
      assert.deepEqual(standard({ boards: [board] }, 'onboarding').steps[0].actorIds, [
        'qa-a',
        'qa-b',
      ]);
      assert.equal(
        standard({ boards: [board] }, 'onboarding').steps[0].support,
        'Texto em andamento',
      );
    });

    await check('Perfil cadastrado é validado e fica disponível no caso de uso', async () => {
      await registry('Perfis');
      await nav('Adicionar');
      await dialog.getByLabel('Nome', { exact: true }).fill('US Person');
      await dialog.getByRole('alert').filter({ hasText: 'mesmo nome' }).waitFor();
      await dialog.getByLabel('Nome', { exact: true }).fill('Corporate QA');
      await close();
      await front('Onboarding');
      await nav('Caso de uso');
      await dialog.getByLabel('Corporate QA').check();
      await dialog.getByLabel('Cadastrar novo perfil').fill('corporate qa');
      await dialog.getByLabel('Cadastrar novo perfil').press('Enter');
      await dialog.getByRole('alert').filter({ hasText: 'Já existe um perfil' }).waitFor();
      await dialog.getByLabel('Cadastrar novo perfil').fill('Perfil direto QA');
      await dialog.getByLabel('Cadastrar novo perfil').press('Enter');
      await dialog.getByLabel('Perfil direto QA').waitFor();
      await shot('profiles-desktop');
      await close();
      await registry('Perfis');
      await nav('Editar Corporate QA');
      await dialog.getByLabel('Status').selectOption('Inativo');
      await dialog.getByLabel('Nome', { exact: true }).fill('Corporate renomeado');
      await close();
      const data = (await state()).data;
      const profile = data.profiles.find((item) => item.name === 'Corporate renomeado');
      const item = data.boards.find((board) => board.id === 'onboarding').cases.at(-1);
      assert.ok(item.profiles.includes(profile.id));
      await front('Onboarding');
      await page.getByText('Corporate renomeado / Perfil direto QA').waitFor();
    });

    await check('TESTE 123 mostra o motivo da ausência e segue o marco da etapa', async () => {
      await load((data) => {
        data.boards.find((board) => board.id === 'banking').name = 'Checking Accounts';
      });
      await registry('Funcionalidades');
      await nav('Adicionar funcionalidade');
      await dialog.getByLabel('Funcionalidade', { exact: true }).fill('TESTE 123');
      assert.equal(await dialog.getByLabel('Marco da funcionalidade').count(), 0);
      await dialog.getByText('escolha um contexto/produto e vincule a uma etapa').waitFor();
      await dialog
        .getByLabel('Contexto / produto da funcionalidade')
        .selectOption({ label: 'Checking Accounts' });
      await dialog.getByText('vincule a uma etapa para herdar o marco dela').waitFor();
      await close();
      await page.locator('.bp-catalog-row').filter({ hasText: 'TESTE 123' }).waitFor();
      await nav('Launch Timeline');
      await nav('Ver Timeline Aprofundada');
      const context = page.locator('.oj-roadmap-context').filter({ hasText: 'Checking Accounts' });
      await context.getByText('1 sem etapa vinculada').click();
      await shot('feature-without-step');
      await context.getByRole('button', { name: /TESTE 123/ }).click();
      await openField(
        dialog.getByRole('combobox', { name: 'Etapas vinculadas em Checking Accounts' }),
      );
      await page.getByRole('checkbox', { name: /Cash in/ }).check();
      await page.keyboard.press('Escape');
      await dialog.locator('.oj-derived-release > button').first().click();
      await dialog.getByLabel('Marco desta etapa').selectOption('Release A');
      await close();
      await page.getByLabel('Marco da timeline aprofundada').selectOption('Release A');
      const row = context.locator('.lt-entry').first();
      await row.locator('summary').click();
      await row.getByRole('button', { name: /TESTE 123/ }).waitFor();
      await shot('feature-in-release');
      await registry('Funcionalidades');
      await page.getByLabel('Marco da etapa das funcionalidades').selectOption('Release A');
      const listed = page.locator('.bp-catalog-row').filter({ hasText: 'TESTE 123' });
      assert.match(await listed.innerText(), /Release A/);
      await load((data) => {
        standard(data).steps[0].release = 'Release C';
      });
      await registry('Funcionalidades');
      assert.match(await listed.innerText(), /Release C/);
      assert.equal(
        Object.values((await state()).data.featureRouting).some((item) => 'release' in item),
        false,
      );
    });

    await check('Contexto com itens Legal D-1 e Day-1 mantém todos identificados', async () => {
      await load((data) => {
        const steps = standard(data).steps;
        steps[0].release = 'Legal Day One';
        steps[1].release = 'Day-1';
        steps[2].release = 'Release A';
      });
      await nav('Launch Timeline');
      await nav('Timeline Aprofundada');
      const row = page
        .locator('.oj-roadmap-context')
        .filter({ hasText: 'Checking Accounts' })
        .locator('.lt-entry')
        .first();
      assert.equal(
        await row.locator('[data-study-phase="Day-1"]').innerText(),
        '2 etapas · 1 Legal D-1',
      );
      await row.locator('summary').click();
      assert.equal(
        await row.locator('.oj-study-step').count(),
        standard((await state()).data).steps.length,
      );
      assert.equal(await row.locator('.oj-study-step .oj-status').count(), 1);
      await row.locator('.oj-status').first().scrollIntoViewIfNeeded();
      await shot('legal-mixed');
    });

    await check('Marco antigo da funcionalidade migra só sem conflito', async () => {
      await load((data) => {
        const steps = standard(data).steps;
        for (const step of steps) Object.assign(step, { release: '', featureIds: [] });
        steps[0].featureIds = ['F024'];
        steps[1].featureIds = ['F009', 'F027'];
        data.featureRouting.F024 = { boardId: 'banking', macroId: 'usage', release: 'Release A' };
        data.featureRouting.F009 = { boardId: 'banking', macroId: 'usage', release: 'Release B' };
        data.featureRouting.F027 = { boardId: 'banking', macroId: 'usage', release: 'Release C' };
      });
      const steps = standard((await state()).data).steps;
      assert.equal(steps[0].release, 'Release A');
      assert.equal(steps[1].release, '');
      await registry('Funcionalidades');
      await page.getByText('2 marcos anteriores a revisar').waitFor();
      await shot('pending-releases');
      await page.getByRole('button', { name: 'Marcar como revisado' }).first().click();
      await page.getByText('1 marco anterior a revisar').waitFor();
      await saved();
      const archive = (await state()).data.featureReleaseArchive;
      assert.deepEqual(archive.map((item) => item.release).sort(), [
        'Release A',
        'Release B',
        'Release C',
      ]);
    });

    await check('Catálogo tem uma única tela e o atalho da timeline continua', async () => {
      assert.equal(
        await page.locator('.sidebar').getByRole('button', { name: 'Funcionalidades' }).count(),
        0,
      );
      await nav('Launch Timeline');
      await page.locator('[data-launch-id]').first().locator('summary').first().click();
      await page.getByRole('button', { name: 'Ver funcionalidades na matriz' }).first().click();
      assert.equal(
        await page.getByLabel('Marco original das funcionalidades').inputValue(),
        'Day-1',
      );
      assert.ok(await page.locator('.bp-catalog-row').count());
    });

    await check('Celular sem rolagem lateral da página e sem erros', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      const fits = () =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      assert.ok(await fits());
      await shot('catalog-mobile');
      await sidebar('Visão geral');
      await nav('Abrir guia');
      assert.ok(await fits());
      await shot('guide-mobile');
      assert.deepEqual(errors, []);
    });
    fs.writeFileSync(
      path.join(output, 'results.json'),
      JSON.stringify({ results, errors }, null, 2),
    );
    console.log('Evidências: ' + output);
  } catch (error) {
    await shot('failure').catch(() => {});
    console.error(error.message, errors);
    console.error('Evidências: ' + output);
    process.exitCode = 1;
  } finally {
    if (initial) {
      const current = await state();
      const restored = await api.post(base + '/api/import', {
        headers: { Origin: base },
        data: { revision: current.revision, data: initial },
      });
      assert.equal(restored.status(), 200);
    }
    await browser.close();
  }
})();
