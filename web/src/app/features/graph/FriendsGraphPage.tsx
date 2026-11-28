import { Avatar } from '@astryxdesign/core/Avatar';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { IconButton } from '@astryxdesign/core/IconButton';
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
import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useApiQuery } from '../../lib/data';
import { formatNumber } from '../../lib/format';
import { Loadable } from '../../lib/Loadable';
import { PageHeader } from '../../lib/PageHeader';
import { appUrl, useQueryState } from '../../lib/router';
import { GRAPH_PATH, userHref } from './api';
import './graph.css';
import { GraphCanvas } from './GraphCanvas';
import { factsOf, summaryOf } from './labels';
import { censusOf, findPeople, nameOf, networkOf, topPeople, type Person } from './model';
import type { FriendsGraph } from './types';

/** `isu` is the picked person, `all=1` shows the people without friends too. */
const QUERY = { isu: 0, all: '' };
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

/** The picked person over the graph: who it is and the way to their card. */
function Picked({ person, onClear }: { person: Person; onClear: () => void }) {
  return (
    <section className="fg-picked" aria-label="Выбранный человек">
      <Face person={person} size={40} />
      <VStack gap={0} className="fg-picked-text">
        <Text weight="medium" maxLines={1}>
          {nameOf(person)}
        </Text>
        <Text type="supporting" color="secondary" hasTabularNumbers>
          {factsOf(person)}
        </Text>
      </VStack>
      <Button label="Открыть карточку" href={userHref(person.isu)} size="sm" />
      <IconButton
        label="Снять выделение"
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
        Заявка
      </li>
    </ul>
  );
}

function Graph({ data }: { data: FriendsGraph }) {
  const [query, setQuery] = useQueryState(QUERY);
  const navigate = useNavigate();
  const census = useMemo(() => censusOf(data), [data]);
  const picked = census.byIsu.get(query.isu) ?? null;
  // Somebody without friends is on screen only with everybody, so picking one shows everybody.
  const withLonely = query.all === '1' || picked?.friends === 0;
  const network = useMemo(() => networkOf(census, withLonely), [census, withLonely]);
  const drawnRequests = useMemo(
    () => network.links.filter((link) => link.isPending).length,
    [network],
  );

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
      setQuery(person?.friends === 0 ? { isu, all: '1' } : { isu });
    },
    [census, setQuery],
  );
  const open = useCallback(
    (isu: number, inNewTab: boolean) => {
      if (inNewTab) {
        window.open(appUrl(userHref(isu)), '_blank', 'noopener');
        return;
      }
      // The address remembers the person, so the way back returns to them in the graph.
      pick(isu);
      void navigate(userHref(isu));
    },
    [navigate, pick],
  );
  const showLonely = (isOn: boolean) =>
    // Hiding the people without friends hides a picked one of them: nobody stays picked.
    setQuery(isOn ? { all: '1' } : { all: null, isu: picked?.friends === 0 ? null : query.isu });

  if (census.people.length === 0) {
    return (
      <EmptyState
        icon={<UserSearch size={32} />}
        title="Пользователей пока нет"
        description="Граф появится, когда в приложении кто-нибудь зарегистрируется"
      />
    );
  }

  const summary = summaryOf(network.people.length, census.totals.friendships, drawnRequests);
  return (
    <VStack gap={3}>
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
          label={`Люди без друзей: ${formatNumber(census.totals.lonely)}`}
          value={withLonely}
          isDisabled={census.totals.lonely === 0}
          onChange={showLonely}
        />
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
              description="Ни одной принятой заявки. Можно посмотреть на всех без связей"
              actions={<Button label="Показать всех" onClick={() => showLonely(true)} />}
            />
          </div>
        ) : (
          <div className="fg-stage">
            <GraphCanvas
              network={network}
              selected={picked ? picked.isu : null}
              label={`Граф друзей: ${summary}`}
              onOpen={open}
              onPick={pick}
            />
            {picked ? <Picked person={picked} onClear={() => pick(null)} /> : null}
            <Legend />
          </div>
        )}
      </Card>
    </VStack>
  );
}

/**
 * `/admin/graph`: the whole friendship network as a force-directed graph. A dot is a person, the
 * more friends the larger; a line is a friendship, a dashed one a request nobody answered yet.
 */
export default function FriendsGraphPage() {
  const graph = useApiQuery<FriendsGraph>(GRAPH_PATH);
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
