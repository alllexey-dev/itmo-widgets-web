import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminUserOf, mockUsers } from '../../test/admin';
import { graphOf, graphUserOf, mockGraph } from '../../test/graph';
import { renderApp } from '../../test/render';
import { fail, mockSession, ok, server, userOf } from '../../test/server';

const anna = graphUserOf(500001, 'Анна Смирнова');
const boris = graphUserOf(500002, 'Борис Ковалёв');
const vera = graphUserOf(500003, 'Вера Лебедева');
const gleb = graphUserOf(500004, 'Глеб Орлов');
const nameless = graphUserOf(500005, '');

/** Анна is friends with Борис and Вера; Глеб, who has no friends, asked Анна. */
const graph = graphOf(
  [anna, boris, vera, gleb, nameless],
  [
    [anna.isu, boris.isu],
    [anna.isu, vera.isu],
  ],
  [[gleb.isu, anna.isu]],
);

const picture = () => screen.findByRole('img', { name: /^Граф друзей:/ });
const search = () => screen.getByRole('combobox', { name: 'Найти человека' });
const lonely = () => screen.getByRole('switch', { name: /Люди без друзей/ });

/** The card of the picked person over the graph. */
const picked = () => screen.findByRole('region', { name: 'Выбранный человек' });

afterEach(() => {
  vi.restoreAllMocks();
});

/** jsdom lays nothing out: gives the graph a canvas of 600 by 400 to draw and hit-test on. */
function mockCanvasSize() {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
}

/** Who the graph names in its corner while the mouse is over a dot. */
const hovered = () => screen.queryByRole('note', { name: 'Под указателем' });

/** Moves the mouse over the canvas until it is over the dot of [name]; returns where that is. */
function findDot(canvas: HTMLElement, name: string): { clientX: number; clientY: number } {
  for (let clientY = 4; clientY < 400; clientY += 6) {
    for (let clientX = 4; clientX < 600; clientX += 6) {
      fireEvent.pointerMove(canvas, { clientX, clientY });
      if (hovered()?.textContent.startsWith(name)) return { clientX, clientY };
    }
  }
  throw new Error(`No dot of ${name} on the canvas`);
}

describe('FriendsGraphPage', () => {
  it('draws the people with friends and says how many', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph');

    expect(await screen.findByRole('heading', { name: 'Граф друзей', level: 1 })).toBeVisible();
    expect(await picture()).toHaveAccessibleName('Граф друзей: 3 человека · 2 дружбы');
    expect(screen.getByText('3 человека · 2 дружбы')).toBeVisible();
    expect(lonely()).not.toBeChecked();
    expect(lonely()).toHaveAccessibleName('Люди без друзей: 2');
    const legend = within(screen.getByRole('list', { name: 'Обозначения' }));
    expect(legend.getByText('Дружба')).toBeVisible();
    expect(legend.getByText('Заявка')).toBeVisible();
  });

  it('is in the navigation of an administrator', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph');

    await picture();
    const navigation = within(screen.getByRole('navigation', { name: 'Боковая навигация' }));
    expect(navigation.getByRole('link', { name: 'Граф друзей' })).toHaveAttribute(
      'href',
      '/app/admin/graph',
    );
  });

  it('adds the people without friends and their requests on request, kept in the address', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.click(lonely());

    expect(await picture()).toHaveAccessibleName('Граф друзей: 5 человек · 2 дружбы · 1 заявка');
    expect(location.search).toBe('?all=1');

    await userEvent.click(lonely());

    expect(await picture()).toHaveAccessibleName('Граф друзей: 3 человека · 2 дружбы');
    expect(location.search).toBe('');
  });

  it('finds a person by name and shows who it is with the way to the card', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.type(search(), 'ковалев');
    await userEvent.click(await screen.findByRole('option', { name: /Борис Ковалёв/ }));

    const card = within(await picked());
    expect(card.getByText('Борис Ковалёв')).toBeVisible();
    expect(card.getByText('ИСУ 500002 · 1 друг')).toBeVisible();
    expect(card.getByRole('link', { name: 'Открыть карточку' })).toHaveAttribute(
      'href',
      '/app/admin/users/500002',
    );
    expect(location.search).toBe('?isu=500002');
  });

  it('offers the best connected people before anything is typed', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.click(search());

    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Анна Смирнова'),
      expect.stringContaining('Борис Ковалёв'),
      expect.stringContaining('Вера Лебедева'),
    ]);
    expect(options[0]).toHaveTextContent('ИСУ 500001 · 2 друга · 1 заявка');
  });

  it('shows everybody when the person found by ISU has no friends', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.type(search(), '500004');
    await userEvent.click(await screen.findByRole('option', { name: /Глеб Орлов/ }));

    expect(within(await picked()).getByText('ИСУ 500004 · нет друзей · 1 заявка')).toBeVisible();
    expect(lonely()).toBeChecked();
    expect(await picture()).toHaveAccessibleName('Граф друзей: 5 человек · 2 дружбы · 1 заявка');
    expect(location.search).toBe('?isu=500004&all=1');
  });

  it('says when nobody matches the search', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.type(search(), 'зинаида');

    expect(await screen.findByText('Никого не нашли')).toBeVisible();
  });

  it('opens on the person of the address and lets the pick go', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph?isu=500003');

    const card = within(await picked());
    expect(card.getByText('Вера Лебедева')).toBeVisible();

    await userEvent.click(card.getByRole('button', { name: 'Снять выделение' }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Выбранный человек' })).not.toBeInTheDocument(),
    );
    expect(location.search).toBe('');
  });

  it('names a person without a name by the ISU and shows them with everybody', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph?isu=500005');

    const card = within(await picked());
    expect(card.getByText('ИСУ 500005')).toBeVisible();
    expect(card.getByText('ИСУ 500005 · нет друзей')).toBeVisible();
    expect(lonely()).toBeChecked();

    await userEvent.click(lonely());

    await waitFor(() => expect(location.search).toBe(''));
    expect(screen.queryByRole('region', { name: 'Выбранный человек' })).not.toBeInTheDocument();
  });

  it('ignores a person of the address whom Backend does not have', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph?isu=599999');

    expect(await picture()).toHaveAccessibleName('Граф друзей: 3 человека · 2 дружбы');
    expect(screen.queryByRole('region', { name: 'Выбранный человек' })).not.toBeInTheDocument();
  });

  it('names the person under the mouse and opens their card on a click', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    mockUsers([adminUserOf({ isu: boris.isu, name: boris.name })]);
    renderApp('/admin/graph');
    const canvas = await picture();

    const at = findDot(canvas, 'Борис Ковалёв');

    expect(hovered()).toHaveTextContent('ИСУ 500002 · 1 друг');

    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...at, pointerId: 1 });

    expect(
      await screen.findByRole('heading', { name: 'Борис Ковалёв', level: 1 }),
    ).toBeInTheDocument();
    expect(location.pathname).toBe('/app/admin/users/500002');
  });

  it('keeps the person opened from the graph picked on the way back', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    mockUsers([adminUserOf({ isu: boris.isu, name: boris.name })]);
    renderApp('/admin/graph');
    const canvas = await picture();
    const at = findDot(canvas, 'Борис Ковалёв');
    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...at, pointerId: 1 });
    await screen.findByRole('heading', { name: 'Борис Ковалёв', level: 1 });

    history.back();

    expect(within(await picked()).getByText('Борис Ковалёв')).toBeVisible();
    expect(location.search).toBe('?isu=500002');
  });

  it('does not open a person who was dragged', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    const canvas = await picture();
    const at = findDot(canvas, 'Вера Лебедева');

    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerMove(canvas, {
      clientX: at.clientX + 40,
      clientY: at.clientY + 30,
      pointerId: 1,
    });
    fireEvent.pointerUp(canvas, {
      clientX: at.clientX + 40,
      clientY: at.clientY + 30,
      pointerId: 1,
    });

    expect(location.pathname).toBe('/app/admin/graph');
    expect(location.search).toBe('');
  });

  it('offers to show everybody when nobody has a friend yet', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graphOf([anna, boris], [], [[anna.isu, boris.isu]]));
    renderApp('/admin/graph');

    expect(await screen.findByText('Пока никто не подружился')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Показать всех' }));

    expect(await picture()).toHaveAccessibleName('Граф друзей: 2 человека · 0 дружб · 1 заявка');
    expect(lonely()).toBeChecked();
  });

  it('says when there is nobody at all', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graphOf([]));

    renderApp('/admin/graph');

    expect(await screen.findByText('Пользователей пока нет')).toBeVisible();
  });

  it('reads the graph in one request', async () => {
    mockSession(userOf(['ADMIN']));
    const backend = mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.click(lonely());
    await userEvent.type(search(), 'вера');

    expect(backend.reads()).toBe(1);
  });

  it('offers to try again when the graph does not load', async () => {
    mockSession(userOf(['ADMIN']));
    let isDown = true;
    server.use(
      http.get('*/api/admin/friends/graph', () => (isDown ? fail(500, 'internal') : ok(graph))),
    );
    renderApp('/admin/graph');

    expect(await screen.findByText('Не удалось загрузить граф')).toBeVisible();

    isDown = false;
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));

    expect(await picture()).toBeInTheDocument();
  });

  it('is closed to a moderator without a request', async () => {
    mockSession(userOf(['MODERATOR']));
    const backend = mockGraph(graph);

    renderApp('/admin/graph');

    expect(await screen.findByText('Нет доступа')).toBeVisible();
    expect(backend.reads()).toBe(0);
  });
});
