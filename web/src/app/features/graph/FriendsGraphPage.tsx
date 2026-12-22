import { Avatar } from '@astryxdesign/core/Avatar';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { IconButton } from '@astryxdesign/core/IconButton';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Text } from '@astryxdesign/core/Text';
import {
  Typeahead,
  TypeaheadItem,
  type SearchableItem,
  type SearchSource,
} from '@astryxdesign/core/Typeahead';
import { Search, UserSearch, Waypoints, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApiQuery } from '../../lib/data';
import { formatNumber } from '../../lib/format';
import { Loadable } from '../../lib/Loadable';
import { useNotify } from '../../lib/notify';
import { PageHeader } from '../../lib/PageHeader';
import { appUrl, useQueryState } from '../../lib/router';
import { GRAPH_PATH, userHref } from './api';
import { coloringOf, inkOf, isColorMode, placeOfShade, type Coloring, type Ink } from './coloring';
import './graph.css';
import { GraphCanvas } from './GraphCanvas';
import { factsOf, summaryOf } from './labels';
import { censusOf, findPeople, isLonely, nameOf, networkOf, topPeople, type Person } from './model';
import { Study, Swatch } from './Study';
import type { FriendsGraph } from './types';
import { useFullscreen } from './useFullscreen';

/**
 * `isu` is the picked person, `all=1` shows the people nobody is linked to as well, `color` is
 * what the dots are coloured by: `faculty`, `course` or, absent, nothing.
 */
const QUERY = { isu: 0, all: '', color: '' };
/** The value of the colour switch for dots of one colour. */
const PLAIN = 'plain';
const SHADES_TITLE = { faculty: 'Факультеты', course: 'Курсы' } as const;
const SEARCH_LIMIT = 8;

type PersonItem = SearchableItem<Person>;

function itemOf(person: Person): PersonItem {
  return { id: String(person.isu), label: nameOf(person), auxiliaryData: person };
}

function Face({ person, size }: { person: Person; size: 24 | 40 }) {
  return (
    <Avatar
      name={person.name || undefined}
      src={person.pictureUrl ?? undefined}
      size={size}
      tooltip={false}
    />
  );
}

/**
 * The picked person over the graph: who it is and the way to their card. `ink` is the colour of
 * their dot under a colouring; `hasGroups` says the answer names groups at all.
 */
function Picked({
  person,
  ink,
  hasGroups,
  onClear,
}: {
  person: Person;
  ink: Ink | null;
  hasGroups: boolean;
  onClear: () => void;
}) {
  return (
    <section className="fg-picked" aria-label="Выбранный человек">
      <Face person={person} size={40} />
      <VStack gap={0} className="fg-picked-text">
        <Text weight="medium" maxLines={2}>
          {nameOf(person)}
        </Text>
        <Text type="supporting" color="secondary" hasTabularNumbers>
          {factsOf(person)}
        </Text>
        {hasGroups ? <Study person={person} ink={ink} /> : null}
      </VStack>
      <Button
        className="fg-picked-open"
        label="Открыть карточку"
        href={userHref(person.isu)}
        size="sm"
      />
      <IconButton
        className="fg-picked-clear"
        label="Очистить выбор"
        icon={<X size={16} />}
        variant="ghost"
        size="sm"
        onClick={onClear}
      />
    </section>
  );
}

function Legend() {
  return (
    <ul className="fg-legend" aria-label="Обозначения">
      <li>
        <span className="fg-key" aria-hidden="true" />
        Дружба
      </li>
      <li>
        <span className="fg-key fg-key-pending" aria-hidden="true" />
        Заявка, стрелка к адресату
      </li>
    </ul>
  );
}

/**
 * What each colour is and how many people on screen have it. An entry is a switch: under the
 * pointer or the focus it lights its people for a look, a click keeps the light on.
 */
function Shades({
  coloring,
  held,
  onHold,
  onPeek,
}: {
  coloring: Coloring;
  /** The key of the entry whose light is kept on. */
  held: string | null;
  onHold: (key: string | null) => void;
  onPeek: (key: string | null) => void;
}) {
  return (
    <ul className="fg-shades" aria-label={SHADES_TITLE[coloring.mode]}>
      {coloring.shades.map((shade) => (
        <li key={shade.key}>
          <button
            type="button"
            className="fg-shade"
            aria-pressed={shade.key === held}
            onClick={() => onHold(shade.key === held ? null : shade.key)}
            onPointerEnter={() => onPeek(shade.key)}
            onPointerLeave={() => onPeek(null)}
            onFocus={() => onPeek(shade.key)}
            onBlur={() => onPeek(null)}
          >
            <Swatch ink={shade.ink} />
            <span className="fg-shade-name">{shade.label}</span>
            <span className="fg-shade-count">{formatNumber(shade.count)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Graph({ data }: { data: FriendsGraph }) {
  const [query, setQuery] = useQueryState(QUERY);
  const navigate = useNavigate();
  const notify = useNotify();
  const census = useMemo(() => censusOf(data), [data]);
  const picked = census.byIsu.get(query.isu) ?? null;
  // Somebody nobody is linked to is on screen only with everybody, so picking one shows everybody.
  const isPickedLonely = picked !== null && isLonely(picked);
  const withLonely = query.all === '1' || isPickedLonely;
  const network = useMemo(() => networkOf(census, withLonely), [census, withLonely]);
  // Without groups in the answer there is nothing to colour by, whatever the address says.
  const mode = census.hasGroups && isColorMode(query.color) ? query.color : null;
  const coloring = useMemo(
    () => (mode ? coloringOf(census, network, mode) : null),
    [census, network, mode],
  );
  // The whole graph with its toolbar goes full screen, so the search and the switches come along.
  const root = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(root);
  // The legend entry whose people are lit: the one under the pointer, or else the one kept on.
  const [held, setHeld] = useState<string | null>(null);
  const [peeked, setPeeked] = useState<string | null>(null);
  const lit = peeked ?? held;
  const spot = useMemo(() => (coloring ? placeOfShade(coloring, lit) : null), [coloring, lit]);
  const pickedInk = useMemo(
    () => (coloring && picked ? inkOf(coloring, network, picked.isu) : null),
    [coloring, network, picked],
  );

  // A link to somebody Backend does not have (an account that is gone, a typo) says so once and
  // stops naming them.
  const isUnknown = query.isu !== 0 && picked === null;
  const reported = useRef(0);
  useEffect(() => {
    if (!isUnknown) {
      reported.current = 0;
      return;
    }
    // Once per link: an effect may run twice for one address.
    if (reported.current !== query.isu) notify.show('Такого человека в графе нет');
    reported.current = query.isu;
    setQuery({ isu: null });
  }, [isUnknown, query.isu, notify, setQuery]);

  const source = useMemo<SearchSource<PersonItem>>(
    () => ({
      search: (text) => findPeople(census, text, SEARCH_LIMIT).map(itemOf),
      bootstrap: () => topPeople(census, SEARCH_LIMIT).map(itemOf),
    }),
    [census],
  );
  const pickedItem = useMemo(() => (picked ? itemOf(picked) : null), [picked]);

  const pick = useCallback(
    (isu: number | null) => {
      const person = isu === null ? undefined : census.byIsu.get(isu);
      // A pick, or a click on empty space, takes the light of the legend: one highlight at a time.
      setHeld(null);
      setQuery(person && isLonely(person) ? { isu, all: '1' } : { isu });
    },
    [census, setQuery, setHeld],
  );
  const colorBy = (value: string) => {
    setHeld(null);
    setPeeked(null);
    setQuery({ color: value === PLAIN ? null : value });
  };
  const open = useCallback(
    (isu: number, inNewTab: boolean) => {
      if (inNewTab) {
        window.open(appUrl(userHref(isu)), '_blank', 'noopener');
        return;
      }
      // The person is picked by then, so the address has them and the way back returns to them.
      void navigate(userHref(isu));
    },
    [navigate],
  );
  const showLonely = (isOn: boolean) =>
    // Hiding the people nobody is linked to hides a picked one of them: nobody stays picked.
    setQuery(isOn ? { all: '1' } : { all: null, isu: isPickedLonely ? null : query.isu });

  if (census.people.length === 0) {
    return (
      <EmptyState
        icon={<UserSearch size={32} />}
        title="Пользователей пока нет"
        description="Граф появится, когда в приложении кто-нибудь зарегистрируется"
      />
    );
  }

  const summary = summaryOf(
    network.people.length,
    census.totals.friendships,
    census.totals.requests,
  );
  return (
    <div
      ref={root}
      className="fg-root"
      data-full={fullscreen.mode === 'off' ? undefined : fullscreen.mode}
    >
      <div className="fg-toolbar">
        <div className="fg-search">
          <Typeahead<PersonItem>
            label="Найти человека"
            isLabelHidden
            placeholder="Имя или ИСУ"
            startIcon={<Search size={16} />}
            searchSource={source}
            value={pickedItem}
            onChange={(item) => pick(item ? Number(item.id) : null)}
            hasEntriesOnFocus
            debounceMs={0}
            maxMenuItems={SEARCH_LIMIT}
            emptySearchText="Никого не нашли"
            renderItem={(item) => (
              <TypeaheadItem
                item={item}
                icon={item.auxiliaryData ? <Face person={item.auxiliaryData} size={24} /> : null}
                description={item.auxiliaryData ? factsOf(item.auxiliaryData) : undefined}
              />
            )}
          />
        </div>
        <Switch
          label={`Показывать людей без друзей и заявок (${formatNumber(census.totals.lonely)})`}
          value={withLonely}
          isDisabled={census.totals.lonely === 0}
          onChange={showLonely}
        />
        {census.hasGroups ? (
          <SegmentedControl label="Цвет точек" size="sm" value={mode ?? PLAIN} onChange={colorBy}>
            <SegmentedControlItem value={PLAIN} label="Без цвета" />
            <SegmentedControlItem value="faculty" label="Факультеты" />
            <SegmentedControlItem value="course" label="Курсы" />
          </SegmentedControl>
        ) : null}
        <Text className="fg-summary" type="supporting" color="secondary" hasTabularNumbers>
          {summary}
        </Text>
      </div>
      <Card padding={0} className="fg-card">
        {network.people.length === 0 ? (
          <div className="fg-empty">
            <EmptyState
              icon={<Waypoints size={32} />}
              title="Пока никто не подружился"
              description="Нет ни дружб, ни заявок. Можно посмотреть на всех по отдельности"
              actions={<Button label="Показать всех" onClick={() => showLonely(true)} />}
            />
          </div>
        ) : (
          <div className="fg-stage" data-colors={census.hasGroups ? '' : undefined}>
            <GraphCanvas
              network={network}
              selected={picked ? picked.isu : null}
              coloring={coloring}
              spot={spot}
              hasGroups={census.hasGroups}
              isFullscreen={fullscreen.mode !== 'off'}
              onFullscreen={fullscreen.toggle}
              label={`Граф друзей: ${summary}`}
              onOpen={open}
              onPick={pick}
            />
            {picked ? (
              <Picked
                person={picked}
                ink={pickedInk}
                hasGroups={census.hasGroups}
                onClear={() => pick(null)}
              />
            ) : null}
            <div className="fg-legends">
              {coloring ? (
                <Shades coloring={coloring} held={held} onHold={setHeld} onPeek={setPeeked} />
              ) : null}
              <Legend />
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/**
 * `/admin/graph`: the whole friendship network as a force-directed graph. A dot is a person, the
 * more friends the larger; a line is a friendship, a dashed one with an arrow a request nobody
 * answered yet.
 */
export default function FriendsGraphPage() {
  const graph = useApiQuery<FriendsGraph>(GRAPH_PATH, undefined, {
    // A new answer would lay the graph out again under the user's hand.
    refresh: false,
  });
  return (
    <VStack gap={6}>
      <PageHeader
        title="Граф друзей"
        text="Вся сеть дружбы: чем больше у человека друзей, тем крупнее точка"
      />
      <Loadable resource={graph} label="Загружаем граф" errorTitle="Не удалось загрузить граф">
        {(data) => <Graph data={data} />}
      </Loadable>
    </VStack>
  );
}
