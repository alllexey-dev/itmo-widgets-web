import { Avatar } from '@astryxdesign/core/Avatar';
import { Button } from '@astryxdesign/core/Button';
import {
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@astryxdesign/core/DropdownMenu';
import { IconButton } from '@astryxdesign/core/IconButton';
import { HStack } from '@astryxdesign/core/Stack';
import { useToast } from '@astryxdesign/core/Toast';
import { TopNav, TopNavHeading, TopNavItem } from '@astryxdesign/core/TopNav';
import { LogOut, MonitorSmartphone, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { signOut, siteElsewhere, siteUrl, useNav, type Nav, type NavService } from './nav';
import { isThemeMode, THEME_LABELS, THEME_MODES, useThemeMode } from './themeMode';

/** The cabinet is the site itself, not an entry of the services registry. */
export const CABINET: NavService = { id: 'cabinet', name: 'Кабинет', path: '/app/' };

/** What the cabinet knows better than the menu: its own session and routes. */
export interface Account {
  name: string;
  pictureUrl?: string | null;
  /** The visitor's role in the open service, `Модератор`. */
  role?: string | null;
  profileHref: string;
  devicesHref: string;
  onSignOut: () => Promise<void>;
}

/** The menu of the visitor: the cabinet, then the services; the open one is there in any case. */
export function menuOf(nav: Nav | null, current: NavService, isSignedIn: boolean): NavService[] {
  const services = nav?.services ?? [];
  const items = isSignedIn ? [CABINET, ...services] : [...services];
  return items.some((item) => item.id === current.id) ? items : [...items, current];
}

interface AccountMenuProps {
  account?: Account;
  /** Lists the services too: for a page that has no header on a phone. The open one is left out. */
  withServices?: NavService;
}

/** The account button of every service. */
export function AccountMenu({ account, withServices }: AccountMenuProps) {
  const nav = useNav();
  const toast = useToast();
  const { mode, setMode } = useThemeMode();
  const [isLeaving, setLeaving] = useState(false);
  const name = account?.name ?? (nav?.user ? (nav.user.name ?? `ИСУ ${nav.user.isu}`) : undefined);
  const isSignedIn = name !== undefined;
  const services = withServices
    ? menuOf(nav, withServices, isSignedIn).filter((item) => item.id !== withServices.id)
    : [];

  async function leave() {
    setLeaving(true);
    try {
      if (account) await account.onSignOut();
      else {
        await signOut();
        window.location.assign(siteUrl('/'));
      }
    } catch {
      toast({ type: 'error', body: 'Не удалось выйти' });
      setLeaving(false);
    }
  }

  return (
    <DropdownMenu
      alignment="end"
      hasChevron={false}
      menuWidth={260}
      // The whole menu at once: the default cap of 300 px hides `Выйти` under a scroll.
      menuMaxHeight={560}
      renderTrigger={(trigger) => (
        <IconButton
          {...trigger}
          label={isSignedIn ? `Аккаунт: ${name}` : 'Аккаунт'}
          variant="ghost"
          icon={
            isSignedIn ? (
              <Avatar
                name={name}
                src={account?.pictureUrl ?? undefined}
                size="sm"
                tooltip={false}
              />
            ) : (
              <UserRound size={20} />
            )
          }
        />
      )}
    >
      {services.length > 0 ? (
        <DropdownMenuGroup title="Сервисы">
          {services.map((item) => (
            <DropdownMenuItem key={item.id} label={item.name} href={siteUrl(item.path)} />
          ))}
        </DropdownMenuGroup>
      ) : null}
      {services.length > 0 ? <DropdownMenuDivider /> : null}
      {isSignedIn ? (
        <DropdownMenuGroup title={account?.role ? `${name} · ${account.role}` : name}>
          <DropdownMenuItem
            label="Профиль и приватность"
            icon={<UserRound size={16} />}
            href={account?.profileHref ?? siteUrl('/app/me')}
          />
          <DropdownMenuItem
            label="Устройства"
            icon={<MonitorSmartphone size={16} />}
            href={account?.devicesHref ?? siteUrl('/app/me/devices')}
          />
        </DropdownMenuGroup>
      ) : (
        <DropdownMenuItem
          label={siteElsewhere() ? 'Кабинет' : 'Войти'}
          icon={<UserRound size={16} />}
          href={siteUrl(siteElsewhere() ? '/app/' : '/app/login')}
        />
      )}
      <DropdownMenuDivider />
      <DropdownMenuGroup title="Оформление">
        <DropdownMenuRadioGroup
          label="Оформление"
          value={mode}
          onChange={(value) => {
            if (isThemeMode(value)) setMode(value);
          }}
        >
          {THEME_MODES.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} label={THEME_LABELS[value]} />
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      {isSignedIn ? (
        <>
          <DropdownMenuDivider />
          <DropdownMenuItem
            label="Выйти"
            icon={<LogOut size={16} />}
            isDisabled={isLeaving}
            onClick={() => void leave()}
          />
        </>
      ) : null}
    </DropdownMenu>
  );
}

export interface HeaderProps {
  /** The open service: its item is selected, and shown even when the menu did not load. */
  current: NavService;
  /** Actions of the page, left of the account. */
  end?: ReactNode;
  account?: Account;
}

/** The one header of the site: the same services in the same order wherever the visitor is. */
export function Header({ current, end, account }: HeaderProps) {
  const nav = useNav();
  const isSignedIn = account !== undefined || !!nav?.user;
  return (
    <TopNav
      label="Сервисы"
      heading={
        <TopNavHeading
          heading="ITMO.Widgets"
          headingHref={siteUrl('/')}
          logo={<img className="frame-logo" src="/img/icon.webp" alt="" width={28} height={28} />}
        />
      }
      startContent={menuOf(nav, current, isSignedIn).map((item) => (
        <TopNavItem
          key={item.id}
          label={item.name}
          href={siteElsewhere() && item.id === current.id ? '/' : siteUrl(item.path)}
          isSelected={item.id === current.id}
        />
      ))}
      endContent={
        <HStack gap={2} vAlign="center">
          {end}
          {nav && !isSignedIn ? (
            <Button label="Войти" variant="primary" size="sm" href={siteUrl('/app/login')} />
          ) : null}
          <AccountMenu account={account} />
        </HStack>
      }
    />
  );
}
