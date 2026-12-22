import { AppShell } from '@astryxdesign/core/AppShell';
import { Button } from '@astryxdesign/core/Button';
import { Center } from '@astryxdesign/core/Center';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { MapPinOff } from 'lucide-react';

import { Header } from './Header';
import { siteUrl, type NavService } from './nav';

/** An address a service does not have. */
export function Missing({ current }: { current: NavService }) {
  return (
    <AppShell contentPadding={0} variant="section" topNav={<Header current={current} />}>
      <Center minHeight={480}>
        <EmptyState
          icon={<MapPinOff size={32} />}
          title="Страница не найдена"
          description="Проверьте адрес"
          headingLevel={1}
          actions={<Button label="На главную" href={siteUrl('/')} />}
        />
      </Center>
    </AppShell>
  );
}
