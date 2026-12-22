import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Copy } from 'lucide-react';
import { Mono } from '../../lib/Mono';
import { useNotify } from '../../lib/notify';

interface Props {
  name: string;
  secret: string;
  onClose: () => void;
}

/**
 * The secret of a service, once: Backend keeps only its hash, and nothing here keeps it after the
 * dialog closes. The dialog has to be answered, so a click beside it does not lose the secret.
 */
export function SecretDialog({ name, secret, onClose }: Props) {
  const notify = useNotify();

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret);
      notify.show('Секрет скопирован');
    } catch {
      notify.error('Не удалось скопировать, выделите секрет вручную');
    }
  }

  return (
    <Dialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      purpose="required"
      width={480}
    >
      <Layout
        header={<DialogHeader title="Секрет сервиса" subtitle={name} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              <span className="services-secret">
                <Mono>{secret}</Mono>
              </span>
              <Text type="supporting" color="secondary">
                Впишите его в настройки Caddy и самого сервиса. Больше он нигде не покажется: если
                потеряется, создайте новый.
              </Text>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button
                label="Скопировать"
                icon={<Copy size={16} />}
                variant="secondary"
                onClick={() => void copy()}
              />
              <Button label="Готово" variant="primary" onClick={onClose} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
