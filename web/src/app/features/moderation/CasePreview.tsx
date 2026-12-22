import { Button } from '@astryxdesign/core/Button';
import { Link } from '@astryxdesign/core/Link';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Token } from '@astryxdesign/core/Token';
import { Tooltip } from '@astryxdesign/core/Tooltip';
import { BadgeCheck, Check, ExternalLink, EyeOff, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { counted, formatDateTime, formatRelative } from '../../lib/format';
import {
  CATEGORIES,
  flowLabelOf,
  hostOf,
  matchLabel,
  scoreText,
  SPORT_VERIFICATION,
  VERIFICATION,
  visibilityLabel,
} from './labels';
import { Section } from './Section';
import type {
  LinkAudience,
  PublishedSubjectLink,
  SubjectLinkRevision,
  SubjectLinkTarget,
  TeacherReviewTarget,
} from './types';

/** A short label over its value; a row of them wraps into as many columns as fit. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Version({ number, submittedAt }: { number: number; submittedAt: string }) {
  return (
    <Fact label="Версия">
      № {number} · <span title={formatDateTime(submittedAt)}>{formatRelative(submittedAt)}</span>
    </Fact>
  );
}

/** The address with the host standing out: that is what tells a table from a phishing page. */
function Address({ url }: { url: string }) {
  const host = hostOf(url);
  if (!host) return <>{url}</>;
  const [before = '', ...rest] = url.split(host);
  return (
    <>
      <span className="mod-url-rest">{before}</span>
      <span className="mod-url-host">{host}</span>
      <span className="mod-url-rest">{rest.join(host)}</span>
    </>
  );
}

/** The revision under review as the author wrote it. */
export function LinkPreview({ target, hasKeys }: { target: SubjectLinkTarget; hasKeys: boolean }) {
  const { revision, link } = target;
  const category = CATEGORIES[revision.category];
  const audience = flowLabelOf(target, revision.flowId);
  return (
    <section className="mod-preview" aria-label="Ссылка">
      <div className="mod-preview-head">
        <div className="mod-preview-text">
          <span className="mod-category">
            <category.icon size={16} aria-hidden />
            {category.label}
          </span>
          <span className="mod-preview-title">{revision.title?.trim() || 'Без названия'}</span>
          <span className="mod-url" title={revision.url}>
            <Address url={revision.url} />
          </span>
        </div>
        <Button
          label="Открыть"
          href={revision.url}
          target="_blank"
          rel="noopener noreferrer"
          icon={<ExternalLink size={16} />}
          aria-keyshortcuts="O"
          endContent={
            hasKeys ? (
              <kbd className="mod-key" aria-hidden>
                O
              </kbd>
            ) : undefined
          }
        />
      </div>
      <dl className="mod-facts">
        <Fact label="Кто видит">{visibilityLabel(revision.visibility, audience)}</Fact>
        <Version number={revision.number} submittedAt={revision.submittedAt} />
        <Fact label="Рейтинг">{scoreText(link.score)}</Fact>
        {link.status === 'HIDDEN' ? (
          <Fact label="Состояние">
            <Token label="Скрыта" color="orange" size="sm" icon={<EyeOff size={14} />} />
          </Fact>
        ) : null}
      </dl>
    </section>
  );
}

/** How many published links show before `Показать все`. */
const PUBLISHED_SHOWN = 5;

/**
 * What students of the subject already have, so a repeat is not published twice: the same address
 * first, then the category under review, then the rest in Backend's order. Absent when Backend does
 * not send the list. A repeat or a wrong link is hidden right here, through its own case (`caseId`),
 * which the row also opens.
 */
export function PublishedLinks({
  target,
  onHide,
  hidingId,
}: {
  target: SubjectLinkTarget;
  onHide: (caseId: string) => void;
  /** The case whose link is being hidden. */
  hidingId: string | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { published, revision } = target;
  if (!published) return null;
  const rank = ({ sameUrl, link }: PublishedSubjectLink) =>
    sameUrl ? 0 : link.category === revision.category ? 1 : 2;
  const rows = [...published].sort((a, b) => rank(a) - rank(b));
  // Every repeat shows at once, however many there are.
  const repeats = rows.filter(({ sameUrl }) => sameUrl).length;
  const shown = isOpen ? rows : rows.slice(0, Math.max(PUBLISHED_SHOWN, repeats));

  return (
    <Section title="Уже опубликовано по предмету" count={rows.length || undefined}>
      {rows.length === 0 ? (
        <p className="mod-muted mod-empty">Других общих ссылок за это полугодие нет.</p>
      ) : (
        <ul className="mod-published">
          {shown.map(({ link, sameUrl, caseId }) => {
            const category = CATEGORIES[link.category];
            const title = link.title?.trim() || category.label;
            return (
              <li key={link.id} data-repeat={sameUrl}>
                <category.icon size={16} aria-hidden />
                <div className="mod-published-text">
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Link href={link.url} target="_blank" rel="noopener noreferrer">
                      {title}
                    </Link>
                    {sameUrl ? <Token label="Тот же адрес" color="orange" size="sm" /> : null}
                  </HStack>
                  <span className="mod-muted">
                    {[
                      category.label,
                      hostOf(link.url),
                      visibilityLabel(link.visibility, link.audienceLabel ?? null),
                      `рейтинг ${scoreText(link.score)}`,
                      link.author?.name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                {caseId ? (
                  <div className="mod-published-actions">
                    <Button
                      label="Заявка"
                      aria-label={`Заявка ссылки «${title}»`}
                      href={`/admin/moderation?case=${encodeURIComponent(caseId)}`}
                      variant="ghost"
                      size="sm"
                    />
                    <Button
                      label="Скрыть"
                      aria-label={`Скрыть ссылку «${title}»`}
                      icon={<EyeOff size={16} />}
                      variant="secondary"
                      size="sm"
                      tooltip="Ссылку перестанут видеть все, кроме автора; причину ему не напишут. Вернуть её можно из её заявки."
                      isLoading={hidingId === caseId}
                      isDisabled={hidingId !== null && hidingId !== caseId}
                      onClick={() => onHide(caseId)}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {shown.length < rows.length ? (
        <div className="mod-flows-actions">
          <Button
            label={`Показать все ${rows.length}`}
            variant="ghost"
            size="sm"
            onClick={() => setIsOpen(true)}
          />
        </div>
      ) : null}
    </Section>
  );
}

/** Show the original choices in order. A match for an extra flow is evidence, not a new choice. */
export function LinkFlows({
  options,
  revision,
  action,
}: {
  options: LinkAudience[] | null;
  revision: SubjectLinkRevision;
  action?: ReactNode;
}) {
  const { match, flowId: current, visibility } = revision;
  if (visibility !== 'FLOW' && visibility !== 'ALL') return null;
  if (!options && !match?.length) return null;
  const byId = new Map(match?.map((row) => [row.flowId, row]));
  const people = match?.find((row) => row.sheetPeople != null)?.sheetPeople;
  const rows = [
    ...(byId.has(null) ? [{ flowId: null, label: 'Все потоки предмета', extra: false }] : []),
    ...(options ?? []).map(({ flowId, label }) => ({ flowId, label, extra: false })),
    ...(match ?? [])
      .filter(({ flowId }) => flowId !== null && !options?.some((o) => o.flowId === flowId))
      .map(({ flowId }) => ({ flowId, label: `Поток № ${flowId}`, extra: true })),
  ];

  return (
    <Section title={options ? 'Потоки на выбор' : 'Сверка с таблицей'} count={options?.length}>
      {options ? (
        <p className="mod-muted mod-empty">
          {current === null
            ? 'Автор показал ссылку всем, но мог выбрать один из этих потоков.'
            : 'Из них автор выбирал, кому показать ссылку.'}
        </p>
      ) : null}
      {people != null ? (
        <Text type="label">В таблице {counted(people, ['человек', 'человека', 'человек'])}</Text>
      ) : null}
      <ul className="mod-flows" data-matched={byId.size > 0}>
        {rows.map(({ flowId, label, extra }) => {
          const saved = byId.get(flowId);
          const verdict = saved && matchLabel(saved);
          return (
            <li key={flowId ?? 'all'}>
              <VStack gap={1}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Text>{label}</Text>
                  {flowId === current ? (
                    <Token label="Сейчас" color="blue" size="sm" icon={<Check size={14} />} />
                  ) : null}
                  {verdict ? <Token label={verdict.label} color={verdict.color} size="sm" /> : null}
                  {saved?.suggested ? <Text type="label">Рекомендуем</Text> : null}
                  {extra && options ? <Text type="supporting">Нет в списке автора</Text> : null}
                </HStack>
                {verdict?.details ? <Text type="supporting">{verdict.details}</Text> : null}
              </VStack>
            </li>
          );
        })}
      </ul>
      {action ? <div className="mod-flows-actions">{action}</div> : null}
    </Section>
  );
}

/** Moderators see anonymity and the ISU check as facts; the author is shown even when anonymous. */
export function ReviewPreview({ target }: { target: TeacherReviewTarget }) {
  const { revision, review } = target;
  const verification =
    review.verification === 'VERIFIED' && review.verifiedBasis === 'SPORT_TEACHER'
      ? SPORT_VERIFICATION
      : VERIFICATION[review.verification];
  return (
    <section className="mod-preview" aria-label="Отзыв">
      <div className="mod-tokens">
        <Token
          label={review.anonymous ? 'Анонимно' : 'С именем'}
          size="sm"
          icon={review.anonymous ? <EyeOff size={14} /> : <UserRound size={14} />}
        />
        <Tooltip content={verification.hint}>
          <Token
            label={verification.label}
            description={verification.hint}
            color={verification.color}
            size="sm"
            icon={review.verification === 'VERIFIED' ? <BadgeCheck size={14} /> : undefined}
          />
        </Tooltip>
        {review.hidden ? (
          <Token label="Скрыт" color="orange" size="sm" icon={<EyeOff size={14} />} />
        ) : null}
      </div>
      <p className="mod-review-text">{revision.text}</p>
      <dl className="mod-facts">
        <Fact label="Предмет">{revision.subjectTitle ?? 'Не указан'}</Fact>
        <Version number={revision.number} submittedAt={revision.submittedAt} />
        <Fact label="Рейтинг">{scoreText(review.score)}</Fact>
      </dl>
    </section>
  );
}
