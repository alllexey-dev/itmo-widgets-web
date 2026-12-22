import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { findToast, renderApp } from '../../test/render';
import { fail, mockSession, ok, server, userOf } from '../../test/server';
import { accessOf, mockServices, serviceOf } from '../../test/services';

const groups = [{ name: 'M3205', course: 2, facultyShortName: 'ФИТиП' }];
const ivan = { isu: 311111, name: 'Иван Петров', pictureUrl: null, groups };
const anna = { isu: 400001, name: 'Анна Смирнова', pictureUrl: null, groups };

const lab = serviceOf({ id: 'lab', path: '/lab', name: 'Лаборатория', clientId: 'lab-client' });
const map = serviceOf({
  id: 'map',
  path: '/map',
  name: 'Карта',
  visibility: 'public',
  roles: ['editor'],
});

const withRole = { lab: [accessOf(ivan.isu, { user: ivan, grantedBy: anna })] };

const typist = userEvent.setup({ delay: null });

/** An SVG of [size] characters; what a browser gives the form for a picked file. */
const picture = (size = 40) =>
  new File(['<svg/>'.padEnd(size)], 'icon.svg', { type: 'image/svg+xml' });

const filePicker = (form: HTMLElement) =>
  within(form).getByLabelText(/Значок/, { selector: 'input[type=file]' });

describe('ServicesPage', () => {
  it('lists the services with who they open for and how many people hold a role', async () => {
    mockSession(userOf(['ADMIN']));
    mockServices({ services: [lab, map], access: withRole });

    renderApp('/admin/services');

    const panel = await screen.findByRole('region', { name: 'Все сервисы' });
    expect(await within(panel).findByRole('link', { name: /Лаборатория/ })).toHaveAttribute(
      'href',
      '/app/admin/services/lab',
    );
    expect(panel).toHaveTextContent('/lab · 1 человек с ролью');
    expect(panel).toHaveTextContent('/map · ролей нет');
    expect(within(panel).getByText('Закрытый')).toBeInTheDocument();
    expect(within(panel).getByText('Открытый')).toBeInTheDocument();
  });

  it('is closed to a moderator, without a request', async () => {
    mockSession(userOf(['MODERATOR']));

    renderApp('/admin/services');

    expect(await screen.findByText('Нет доступа')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Сервисы' })).not.toBeInTheDocument();
  });

  it('adds a service and shows its secret once', async () => {
    mockSession(userOf(['ADMIN']));
    const { calls } = mockServices({ services: [map] });
    renderApp('/admin/services');
    await screen.findByRole('link', { name: /Карта/ });

    await typist.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    const form = await screen.findByRole('dialog', { name: /Добавить сервис/ });
    await typist.type(within(form).getByLabelText(/Адрес/), 'lab');
    await typist.type(within(form).getByLabelText(/Название/), 'Лаборатория');
    await typist.upload(filePicker(form), picture());
    await waitFor(() =>
      expect(form.querySelector('img')).toHaveAttribute(
        'src',
        expect.stringContaining('data:image/svg+xml'),
      ),
    );
    await typist.click(within(form).getByRole('button', { name: 'Добавить' }));

    const secret = await screen.findByRole('alertdialog', { name: /Секрет сервиса/ });
    expect(secret).toHaveTextContent(/iwsvc_/);
    expect(calls).toEqual([
      'save lab {"path":"/lab","name":"Лаборатория","icon":"data:image/","visibility":"closed","roles":["member","admin"],"clientId":null}',
    ]);
    await typist.click(within(secret).getByRole('button', { name: 'Готово' }));
    await waitFor(() => expect(screen.queryByText(/iwsvc_/)).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: /Лаборатория/ })).toBeInTheDocument();
  });

  it('refuses a taken address, an odd role and a large icon before asking Backend', async () => {
    mockSession(userOf(['ADMIN']));
    const { calls } = mockServices({ services: [map] });
    renderApp('/admin/services');
    await screen.findByRole('link', { name: /Карта/ });

    await typist.click(screen.getByRole('button', { name: 'Добавить сервис' }));
    const form = await screen.findByRole('dialog', { name: /Добавить сервис/ });
    await typist.type(within(form).getByLabelText(/Адрес/), 'map');
    await typist.clear(within(form).getByLabelText(/Роли/));
    await typist.type(within(form).getByLabelText(/Роли/), 'Главный');
    await typist.upload(filePicker(form), picture(9000));
    expect(await within(form).findByText('Картинка больше 6 КБ')).toBeInTheDocument();
    await typist.click(within(form).getByRole('button', { name: 'Добавить' }));

    expect(await within(form).findByText('Такой сервис уже есть')).toBeInTheDocument();
    expect(within(form).getByText('Введите название')).toBeInTheDocument();
    expect(within(form).getByText(/первой — буква/)).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});

describe('ServicePage', () => {
  it('shows who holds a role, by name or by number, and who granted it', async () => {
    mockSession(userOf(['ADMIN']));
    mockServices({
      services: [lab],
      access: { lab: [...withRole.lab, accessOf(322222, { role: 'admin' })] },
    });

    renderApp('/admin/services/lab');

    const list = await screen.findByRole('list', { name: 'У кого есть доступ' });
    const [first, second] = within(list).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(first).toHaveTextContent('Иван Петров');
    expect(first).toHaveTextContent('Участник');
    expect(first).toHaveTextContent('(Анна Смирнова)');
    expect(within(first).getByRole('link', { name: 'Иван Петров' })).toHaveAttribute(
      'href',
      '/app/admin/users/311111',
    );
    expect(second).toHaveTextContent('ИСУ 322222');
    expect(second).toHaveTextContent('Администратор');
    expect(second).toHaveTextContent('ещё не заходил в ITMO.Widgets');
  });

  it('grants a role by ISU number', async () => {
    mockSession(userOf(['ADMIN']));
    const { calls } = mockServices({ services: [lab], people: [ivan] });
    renderApp('/admin/services/lab');
    await screen.findByText('Ролей ни у кого нет');

    await typist.type(screen.getByLabelText('Номер ИСУ'), '3111');
    await typist.click(screen.getByRole('button', { name: 'Выдать доступ' }));
    expect(await screen.findByText('Номер ИСУ — шесть цифр')).toBeInTheDocument();
    expect(calls).toEqual([]);

    await typist.type(screen.getByLabelText('Номер ИСУ'), '11');
    await typist.click(screen.getByRole('button', { name: 'Выдать доступ' }));

    expect(await findToast('Иван Петров: Участник')).toBeInTheDocument();
    expect(calls).toEqual(['grant lab 311111 member']);
    const list = await screen.findByRole('list', { name: 'У кого есть доступ' });
    expect(within(list).getByRole('link', { name: 'Иван Петров' })).toBeInTheDocument();
    expect(screen.getByLabelText('Номер ИСУ')).toHaveValue('');
  });

  it('revokes a role after a question that says what ends', async () => {
    mockSession(userOf(['ADMIN']));
    const { calls } = mockServices({
      services: [lab],
      access: withRole,
      connections: { [ivan.isu]: 1 },
    });
    renderApp('/admin/services/lab');

    await typist.click(await screen.findByRole('button', { name: 'Отозвать доступ: Иван Петров' }));
    const question = await screen.findByRole('alertdialog', { name: /Отозвать доступ/ });
    expect(question).toHaveTextContent(
      'Иван Петров: сервис «Лаборатория» закроется сразу, и подключение аккаунта к сервису пропадёт.',
    );
    expect(calls).toEqual([]);
    await typist.click(within(question).getByRole('button', { name: 'Отозвать' }));

    expect(await findToast('Доступ и подключение отозваны')).toBeInTheDocument();
    expect(calls).toEqual(['revoke lab 311111']);
    expect(await screen.findByText('Ролей ни у кого нет')).toBeInTheDocument();
  });

  it('keeps a role people hold and names an unknown client in the form', async () => {
    mockSession(userOf(['ADMIN']));
    mockServices({ services: [lab], access: withRole });
    renderApp('/admin/services/lab');
    await screen.findByRole('list', { name: 'У кого есть доступ' });

    await typist.click(screen.getByRole('button', { name: 'Изменить' }));
    const form = await screen.findByRole('dialog', { name: /Изменить сервис/ });
    expect(within(form).queryByLabelText(/Адрес/)).not.toBeInTheDocument();
    const roles = within(form).getByLabelText(/Роли/);
    await typist.clear(roles);
    await typist.type(roles, 'admin');
    await typist.click(within(form).getByRole('button', { name: 'Сохранить' }));
    expect(await within(form).findByText(/сначала заберите её у людей/)).toBeInTheDocument();

    const client = within(form).getByLabelText(/ID клиента/);
    await typist.clear(client);
    await typist.type(client, 'unknown-client');
    await typist.click(within(form).getByRole('button', { name: 'Сохранить' }));
    expect(await within(form).findByText('Такого клиента нет')).toBeInTheDocument();
  });

  it('replaces the secret after a question', async () => {
    mockSession(userOf(['ADMIN']));
    const { calls } = mockServices({ services: [lab] });
    renderApp('/admin/services/lab');

    await typist.click(await screen.findByRole('button', { name: 'Новый секрет' }));
    const question = await screen.findByRole('alertdialog', { name: /Создать новый секрет/ });
    await typist.click(within(question).getByRole('button', { name: 'Создать' }));

    expect(await screen.findByRole('alertdialog', { name: /Секрет сервиса/ })).toHaveTextContent(
      /iwsvc_/,
    );
    expect(calls).toEqual(['secret lab']);
  });

  it('says that a service is not there', async () => {
    mockSession(userOf(['ADMIN']));
    mockServices({ services: [map] });

    renderApp('/admin/services/lab');

    expect(await screen.findByText('Сервис не найден')).toBeInTheDocument();
  });
});

describe("the site's cookie", () => {
  function countAsks(answer: () => Response) {
    const asked: string[] = [];
    server.use(
      http.post('*/api/client/sso', ({ request }) => {
        asked.push(request.headers.get('X-Web-Request') ?? '');
        return answer();
      }),
    );
    return asked;
  }

  it('is asked for once in a tab, after the sign-in is known', async () => {
    mockSession(userOf(['ADMIN']));
    mockServices({ services: [map] });
    const asked = countAsks(() => ok(null));

    const { unmount } = renderApp('/admin/services');
    await screen.findByRole('link', { name: /Карта/ });
    await waitFor(() => expect(asked).toEqual(['1']));
    unmount();
    renderApp('/admin/services');
    await screen.findByRole('link', { name: /Карта/ });

    expect(asked).toEqual(['1']);
  });

  it('is not missed when Backend does not know the route', async () => {
    mockSession(userOf(['ADMIN']));
    mockServices({ services: [map] });
    const asked = countAsks(() => fail(404, 'not_found'));

    renderApp('/admin/services');

    expect(await screen.findByRole('link', { name: /Карта/ })).toBeInTheDocument();
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(screen.queryByText('Не найдено')).not.toBeInTheDocument();
  });
});
