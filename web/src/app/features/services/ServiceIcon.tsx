import { Globe } from 'lucide-react';
import { IconTile } from '../../lib/IconTile';
import './services.css';

/** The icon of a service in the same square as `IconTile`; a globe while there is none. */
export function ServiceIcon({ src }: { src: string }) {
  if (!src) return <IconTile icon={Globe} />;
  return (
    <span className="services-icon">
      <img src={src} alt="" width={20} height={20} />
    </span>
  );
}
