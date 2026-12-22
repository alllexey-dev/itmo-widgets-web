import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderInApp } from '../../test/render';
import { RankList, SegmentBar } from './charts';
import type { Segment } from './model';
import { FoldedTable } from './tables';

const part = (label: string, value: number): Segment => ({
  key: label,
  label,
  value,
  color: 'blue',
});

const names = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('RankList', () => {
  it('puts the largest part first and names the empty ones in one line', () => {
    renderInApp(
      <RankList segments={[part('Спам', 1), part('Другое', 3), part('Дубль', 0)]} label="Жалобы" />,
    );

    const [first, second, absent] = names(screen.getByRole('list', { name: 'Жалобы' }));
    expect(first).toMatch(/^Другое3.*75,0/);
    expect(second).toMatch(/^Спам1.*25,0/);
    expect(absent).toBe('Нет: Дубль');
  });

  it('keeps an order that means something', () => {
    renderInApp(
      <RankList segments={[part('Сегодня', 1), part('Вчера', 3)]} label="Давность" isOrdered />,
    );

    expect(names(screen.getByRole('list', { name: 'Давность' }))[0]).toMatch(/^Сегодня/);
  });
});

describe('SegmentBar', () => {
  it('names the parts that are zero without a row for each', () => {
    renderInApp(
      <SegmentBar
        segments={[part('Готовы', 5), part('Скрыты', 0), part('С ошибкой', 0)]}
        label="Сводки"
      />,
    );

    expect(screen.getByText('Нет: Скрыты, С ошибкой')).toBeInTheDocument();
    expect(screen.getByText('Готовы')).toBeInTheDocument();
  });
});

describe('FoldedTable', () => {
  const columns = [{ key: 'name', header: 'Имя' }];
  const rowsOf = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ id: String(index), name: `Строка ${index}` }));

  it('shows the first rows and unfolds the rest on demand', async () => {
    renderInApp(<FoldedTable rows={rowsOf(6)} shown={3} columns={columns} label="Строки" />);
    expect(screen.getAllByRole('row')).toHaveLength(4);

    await userEvent.click(screen.getByRole('button', { name: 'Показать все 6' }));
    expect(screen.getAllByRole('row')).toHaveLength(7);

    await userEvent.click(screen.getByRole('button', { name: 'Свернуть' }));
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it('does not hide a single row behind a button', () => {
    renderInApp(<FoldedTable rows={rowsOf(4)} shown={3} columns={columns} label="Строки" />);

    expect(screen.getAllByRole('row')).toHaveLength(5);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
