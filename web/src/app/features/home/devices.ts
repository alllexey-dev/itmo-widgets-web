import { AppWindow, MonitorSmartphone, Smartphone, type LucideIcon } from 'lucide-react';
import { CLIENT_KINDS, osLabel, phoneName } from '../../lib/clients';
import { formatDate, formatRelative } from '../../lib/format';
import type { Connection, Devices, Install } from './types';

export interface DeviceRow {
  id: string;
  icon: LucideIcon;
  title: string;
  text: string;
  /** Works right now: this browser, or an agent that keeps polling. */
  isOnline: boolean;
  /** "3 дн. назад": the last activity of a device that is not online. */
  seen?: string;
}

interface ClientType {
  label: string;
  icon: LucideIcon;
}

// What a connected client is for the student first, its technical name second. Backend may add
// client types; an unknown one shows as a generic device.
const CLIENTS: Partial<Record<string, ClientType>> = {
  web: { label: 'Браузер', icon: CLIENT_KINDS.WEB.icon },
  agent: { label: 'Программа на компьютере (агент)', icon: CLIENT_KINDS.AGENT.icon },
  mcp: { label: 'ИИ-помощник (MCP)', icon: CLIENT_KINDS.MCP.icon },
  app: { label: 'Приложение', icon: AppWindow },
};
const DEVICE: ClientType = { label: 'Устройство', icon: MonitorSmartphone };

function connectionRow(connection: Connection, own: boolean, now: Date): DeviceRow {
  const { label, icon } = CLIENTS[connection.client] ?? DEVICE;
  const base = { id: `connection-${connection.id}`, icon };
  if (own) {
    return {
      ...base,
      title: 'Этот браузер',
      text: `${connection.name} · вход ${formatDate(connection.createdAt, now)}`,
      isOnline: true,
    };
  }
  return {
    ...base,
    title: connection.name,
    text: label,
    isOnline: connection.live,
    seen: connection.lastUsedAt ? formatRelative(connection.lastUsedAt, now) : undefined,
  };
}

function installRow(install: Install, now: Date): DeviceRow {
  const platform = CLIENT_KINDS[install.platform].label;
  return {
    id: `install-${install.instanceId}`,
    icon: Smartphone,
    title: phoneName(install.platform, install.deviceName),
    text: [
      `ITMO.Widgets ${install.version}`,
      install.os ? osLabel(install.platform, install.os) : platform,
    ].join(' · '),
    isOnline: false,
    seen: formatRelative(install.lastSeenAt, now),
  };
}

/**
 * This browser, the phones with the app, then the other connections. A revoked connection is only
 * waiting for the phone to end its ITMO session and is not a device any more.
 */
export function deviceRows(devices: Devices, ownId: string, now = new Date()): DeviceRow[] {
  const connections = devices.connections.filter((connection) => connection.revokedAt === null);
  const own = connections.filter((connection) => connection.id === ownId);
  const others = connections.filter((connection) => connection.id !== ownId);
  return [
    ...own.map((connection) => connectionRow(connection, true, now)),
    ...devices.installs.map((install) => installRow(install, now)),
    ...others.map((connection) => connectionRow(connection, false, now)),
  ];
}
