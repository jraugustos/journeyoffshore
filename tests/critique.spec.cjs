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
      await openField(page.getByRole('button', { name: 'Editar capacidades de KYC' }));
      await popup.locator('textarea').first().fill('Texto em andamento');
      await page.keyboard.press('Escape');
      await nav('Abrir guia');
      await dialog.getByRole('button', { name: 'Avançar' }).click();
      await dialog.getByRole('button', { name: 'Sair do guia' }).click();
      await page.locator('.oj-lane').filter({ hasText: 'Texto em andamento' }).waitFor();
      await page.unroute('**/api/workspace');
      await saved();
      assert.equal(
        standard((await state()).data, 'onboarding').steps[0].capabilityNotes,
        'Texto em andamento',
      );
    });

    await check('Ator e canal ficam cada um na sua linha', async () => {
      const link = [{ actorId: 'qa-a', channelIds: ['qa-x'] }];
      await load((data) => {
        data.actors.push({ id: 'qa-a', name: 'Cliente QA' }, { id: 'qa-b', name: 'Banker QA' });
        data.channels.push({ id: 'qa-x', name: 'App QA' }, { id: 'qa-y', name: 'CRM QA' });
        const step = standard(data, 'onboarding').steps[0];
        step.actorIds = ['qa-a', 'qa-b'];
        step.channelIds = ['qa-x'];
        step.actorChannels = link;
        step.support = 'Texto antigo da etapa';
      });
      await front('Onboarding');
      const cell = (name) => page.getByRole('button', { name: 'Editar ' + name + ' de KYC' });
      assert.doesNotMatch(await cell('ator').innerText(), /App QA|Canal/);
      assert.doesNotMatch(await cell('canal').innerText(), /Cliente QA|Usado por/);
      assert.equal(await page.getByText('Atendimento na etapa').count(), 0);
      await openField(cell('canal'));
      await popup.getByRole('checkbox', { name: 'CRM QA' }).check();
      await page.keyboard.press('Escape');
      await saved();
      const step = standard((await state()).data, 'onboarding').steps[0];
      assert.deepEqual(step.channelIds, ['qa-x', 'qa-y']);
      assert.deepEqual(step.actorChannels, link);
      await shot('actor-channel-desktop');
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

    await check('Suporte liga, abre as definições e desliga sem apagar', async () => {
      await sidebar('Visão geral');
      const toggle = page.getByRole('switch', { name: 'Suporte de Onboarding', exact: true });
      const board = async () =>
        (await state()).data.boards.find((item) => item.id === 'onboarding');
      assert.equal(await toggle.getAttribute('aria-checked'), 'false');
      await openField(toggle);
      await popup.getByText('1 registro de atendimento nas etapas').waitFor();
      await popup.getByText('Texto antigo da etapa').waitFor();
      await openField(popup.getByRole('combobox', { name: 'Canais de ajuda' }));
      await page.getByRole('checkbox', { name: 'App QA' }).last().check();
      await page.keyboard.press('Escape');
      await popup.getByLabel('Como pedir ajuda').fill('Chat no aplicativo');
      await shot('support-desktop');
      await page.keyboard.press('Escape');
      await saved();
      await page.reload();
      await saved();
      assert.equal(await toggle.getAttribute('aria-checked'), 'true');
      await openField(toggle);
      await saved();
      assert.equal(await toggle.getAttribute('aria-checked'), 'false');
      assert.equal(await popup.count(), 0);
      assert.deepEqual((await board()).contextSupport, {
        channelIds: ['qa-x'],
        note: 'Chat no aplicativo',
        enabled: false,
      });
      await openField(page.getByRole('button', { name: 'Definições de suporte de Onboarding' }));
      assert.equal(await popup.getByLabel('Como pedir ajuda').inputValue(), 'Chat no aplicativo');
      await page.keyboard.press('Escape');
      await saved();
      assert.equal(await toggle.getAttribute('aria-checked'), 'true');
      const step = standard({ boards: [await board()] }, 'onboarding').steps[0];
      assert.deepEqual(step.actorIds, ['qa-a', 'qa-b']);
      assert.equal(step.support, 'Texto antigo da etapa');
    });

    await check('Blueprint ocupa a tela, com topo fixo e rolagem lateral visível', async () => {
      const box = (selector) =>
        page.locator(selector).evaluate((el) => el.getBoundingClientRect().toJSON());
      const settle = () => page.waitForTimeout(200);
      const jump = (y) =>
        page.evaluate((top) => {
          const frame = document.querySelector('.oj-bp-frame').getBoundingClientRect();
          scrollTo({ top: scrollY + frame.top + top, behavior: 'instant' });
        }, y);
      for (const width of [1440, 2300, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await settle();
        const main = await box('.main'),
          frame = await box('.oj-bp-frame');
        assert.ok(main.width - frame.width <= 58, width + ': margem ' + (main.width - frame.width));
        await jump(300);
        await settle();
        const top = await box('.topbar'),
          head = await box('.oj-bp-head'),
          bar = await box('.oj-bp-bar');
        assert.ok(Math.abs(head.top - top.bottom) <= 1, width + ': topo solto');
        const rows = await box('.oj-bp-head-scroll');
        assert.equal(Math.round(rows.top - head.top), 12, width + ': linhas coladas no topo');
        assert.ok(
          await page.evaluate(
            ({ x, y }) => document.elementFromPoint(x, y).matches('.oj-bp-head'),
            { x: rows.left + rows.width / 2, y: rows.top - 6 },
          ),
          width + ': conteúdo aparece na margem',
        );
        assert.ok(bar.top > head.bottom && bar.bottom <= 845, width + ': barra fora da tela');
        await page.getByRole('button', { name: 'Ver próximas etapas' }).click();
        await page.waitForTimeout(900);
        const lefts = await page.evaluate(() =>
          ['.oj-bp-head-scroll', '.oj-blueprint-scroll', '.oj-bp-bar-scroll'].map(
            (item) => document.querySelector(item).scrollLeft,
          ),
        );
        assert.ok(lefts[0] > 100, 'não rolou: ' + lefts);
        assert.ok(
          lefts.every((left) => Math.abs(left - lefts[0]) <= 1),
          'fora de sincronia: ' + lefts,
        );
        // The end of the bar is the end of the blueprint, and columns match their context.
        await page
          .locator('.oj-bp-bar-scroll')
          .evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }));
        await settle();
        const ends = await page.evaluate(() => {
          const el = document.querySelector('.oj-blueprint-scroll');
          const right = (item) =>
            [...document.querySelectorAll(item)].at(-1).getBoundingClientRect().right;
          return {
            left: el.scrollWidth - el.clientWidth - el.scrollLeft,
            columns: right('.oj-product') - right('.oj-step'),
          };
        });
        assert.ok(Math.abs(ends.left) <= 1 && Math.abs(ends.columns) <= 1, JSON.stringify(ends));
        await shot('blueprint-fixo-' + width);
      }
      await page.setViewportSize({ width: 2300, height: 1000 });
      await front('Onboarding');
      await page.locator('.board-head').waitFor();
      await settle();
      assert.equal(await page.locator('.oj-bp-bar').isVisible(), false);
      await page.setViewportSize({ width: 1440, height: 1000 });
    });

    await check('Card da etapa separa marco, status, objetivo e perfis', async () => {
      await front('Onboarding');
      const button = (name) => page.getByRole('button', { name, exact: true });
      const objective = button('Objetivo de KYC: a definir');
      assert.equal(await objective.innerText(), 'Definir objetivo');
      await openField(objective);
      await popup.getByLabel('Objetivo do processo').selectOption('Contratar');
      await page.keyboard.press('Escape');
      await saved();
      assert.equal(await button('Objetivo de KYC: Contratar').innerText(), 'Contratar');
      assert.equal(await button('Alterar marco de KYC').innerText(), 'Definir marco');
      await openField(button('Alterar marco de KYC'));
      await popup.getByLabel('Marco desta etapa').selectOption('Day-1');
      await page.keyboard.press('Escape');
      await saved();
      assert.equal(await button('Alterar marco de KYC').innerText(), 'Day-1');
      await openField(button('Alterar status de KYC'));
      await popup.getByLabel('Status').selectOption('Priorizado');
      await page.keyboard.press('Escape');
      await saved();
      assert.equal(await button('Alterar status de KYC').innerText(), 'Priorizado');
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

    await check('Filtro de perfil mostra o percurso marcado nas etapas', async () => {
      await sidebar('Visão geral');
      await nav('Limpar filtros');
      const cells = page.locator('.oj-step'),
        filter = page.locator('.bp-toolbar').getByLabel('Perfil');
      const everyone = await cells.count();
      await filter.selectOption({ label: 'US Person' });
      assert.equal(await cells.count(), everyone);
      await front('Checking|^Banking');
      const steps = standard((await state()).data).steps;
      const tag = (step) => page.getByRole('button', { name: 'Perfis de ' + step.name + ':' });
      assert.equal(await cells.count(), steps.length);
      assert.equal(await tag(steps[0]).innerText(), 'Sem marcação');
      await openField(tag(steps[0]));
      const choose = (profile, use) =>
        popup.getByRole('group', { name: profile }).getByText(use, { exact: true }).click();
      await choose('US Person', 'Atende');
      await saved();
      await shot('step-profiles-popover');
      await page.keyboard.press('Escape');
      assert.equal(await tag(steps[0]).innerText(), 'Atende');
      await openField(tag(steps[1]));
      await choose('US Person', 'Não usa');
      await saved();
      await page.keyboard.press('Escape');
      assert.equal(await cells.count(), steps.length - 1);
      assert.equal(await tag(steps[1]).count(), 0);
      await page.getByText('1 etapa não usada por US Person').waitFor();
      await shot('step-profiles-filtered');
      await filter.selectOption({ label: 'Private Onshore' });
      assert.equal(await cells.count(), steps.length);
      await filter.selectOption('all');
      assert.equal(await tag(steps[1]).innerText(), 'Não usa: US Person');
      await shot('step-profiles-all');
      await page.reload();
      await saved();
      assert.deepEqual(standard((await state()).data).steps[1].profileUse, {
        'US Person': 'Não usa',
      });
    });

    await check('Caso de uso escolhido acompanha o filtro de perfil', async () => {
      await load((data) => {
        const board = data.boards.find((row) => row.id === 'banking'),
          item = structuredClone(standard(data));
        Object.assign(item, { uid: 'qa-us', title: 'Caso US QA', isDefault: false });
        item.profiles = ['US Person'];
        item.steps = [{ ...item.steps[0], uid: 'qa-us-step', name: 'Etapa US QA' }];
        board.cases.push(item);
      });
      await front('Checking|^Banking');
      const step = page.getByRole('button', { name: 'Etapa US QA', exact: true }),
        filter = page.locator('.bp-toolbar').getByLabel('Perfil');
      await page.locator('.oj-product').getByRole('combobox').click();
      await page.getByRole('radio', { name: 'Caso US QA' }).click();
      await step.waitFor();
      await filter.selectOption({ label: 'Private Onshore' });
      await page.getByRole('heading', { name: 'Blueprint padrão' }).waitFor();
      assert.equal(await step.count(), 0);
      await filter.selectOption({ label: 'US Person' });
      await step.waitFor();
      await page.getByRole('heading', { name: 'Caso US QA' }).waitFor();
      await nav('Etapa');
      await dialog.getByLabel('Etapa do processo').fill('Etapa nova US QA');
      await close();
      await page.getByRole('button', { name: 'Etapa nova US QA', exact: true }).waitFor();
      await load((data) => {
        const board = data.boards.find((row) => row.id === 'banking');
        board.cases = board.cases.filter((row) => row.uid !== 'qa-us');
      });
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
      await nav('Timeline');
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
      await page.getByLabel('Marco da timeline').selectOption('Release A');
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
      await nav('Timeline');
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

    await check('Catálogo tem uma única tela e a Timeline tem uma única visão', async () => {
      assert.equal(
        await page.locator('.sidebar').getByRole('button', { name: 'Funcionalidades' }).count(),
        0,
      );
      await nav('Timeline');
      await page.getByRole('heading', { name: 'Timeline', exact: true }).waitFor();
      assert.equal(
        await page.getByText(/Launch Timeline|Timeline (Planejada|Aprofundada)/).count(),
        0,
      );
      assert.equal(await page.locator('[data-launch-id]').count(), 0);
      assert.ok(await page.locator('[data-study-case]').count());
      await registry('Funcionalidades');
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
