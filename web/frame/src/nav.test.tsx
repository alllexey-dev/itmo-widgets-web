import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fail, ok, server } from '../../src/app/test/server';
import { FrameProviders } from './FrameProviders';
import { Header, menuOf } from './Header';
import {
  configureSite,
  currentVisit,
  forgetNav,
  keptUser,
  resetNavForTests,
  type Nav,
  type NavService,
} from './nav';

const MAP: NavService = { id: 'map', name: 'Карта', path: '/map/' };
const IDEAS: NavService = { id: 'ideas', name: 'Идеи', path: '/ideas/' };
const ANNA = { isu: 400001, name: 'Анна Смирнова' };

function answer(nav: Nav) {
  server.use(http.get('*/api/nav', () => ok(nav)));
}

const show = () =>
  render(
    <FrameProviders>
      <Header current={MAP} />
    </FrameProviders>,
  );

const items = () => screen.getAllByRole('link').map((link) => link.textContent.trim());

describe('the header of the site', () => {
  it('shows a visitor the public services and the sign-in', async () => {
    answer({ user: null, services: [IDEAS, MAP] });
    show();

    expect(await screen.findByRole('link', { name: 'Войти' })).toBeInTheDocument();
    expect(items()).toEqual(['ITMO.Widgets', 'Идеи', 'Карта', 'Войти']);
    expect(screen.getByRole('link', { name: 'Карта' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows a signed-in visitor the cabinet and their account', async () => {
    answer({ user: ANNA, services: [IDEAS, MAP] });
    show();

    expect(await screen.findByRole('button', { name: /Анна Смирнова/ })).toBeInTheDocument();
    expect(items()).toEqual(['ITMO.Widgets', 'Кабинет', 'Идеи', 'Карта']);
  });

  it('names a visitor without a name by the ISU number', async () => {
    answer({ user: { isu: 400001, name: null }, services: [] });
    show();

    expect(await screen.findByRole('button', { name: 'Аккаунт: ИСУ 400001' })).toBeInTheDocument();
  });

  it('opens without Backend, with the open service only', async () => {
    server.use(http.get('*/api/nav', () => HttpResponse.error()));
    show();

    expect(await screen.findByRole('link', { name: 'Карта' })).toBeInTheDocument();
    expect(items()).toEqual(['ITMO.Widgets', 'Карта']);
  });

  it('starts the next page with the last answer and drops it on a sign-out', async () => {
    answer({ user: ANNA, services: [IDEAS, MAP] });
    const first = show();
    await screen.findByRole('link', { name: 'Кабинет' });
    first.unmount();
    resetNavForTests();
    server.use(http.get('*/api/nav', () => fail(503, 'unavailable')));

    show();
    expect(items()).toEqual(['ITMO.Widgets', 'Кабинет', 'Идеи', 'Карта']);

    sessionStorage.setItem('kept-by-a-service', 'Анна');
    const visit = currentVisit();
    forgetNav();
    expect(sessionStorage).toHaveLength(0);
    expect(keptUser()).toBeNull();
    // Other tabs learn from it that what they keep is of an ended sign-in.
    expect(currentVisit()).not.toBe(visit);
  });

  it('asks nothing on a domain of its own and links to the site', async () => {
    let asked = 0;
    server.use(
      http.get('*/api/nav', () => {
        asked += 1;
        return ok({ user: ANNA, services: [IDEAS] });
      }),
    );
    configureSite('https://site.example');
    show();

    expect(screen.getByRole('link', { name: 'Карта' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'ITMO.Widgets' })).toHaveAttribute(
      'href',
      'https://site.example/',
    );
    await Promise.resolve();
    expect(asked).toBe(0);
    expect(items()).toEqual(['ITMO.Widgets', 'Карта']);
  });

  it('lists the open service even when the registry does not know it', () => {
    expect(menuOf({ user: null, services: [IDEAS] }, MAP, false)).toEqual([IDEAS, MAP]);
    expect(menuOf(null, MAP, true).map((item) => item.id)).toEqual(['cabinet', 'map']);
  });
});
