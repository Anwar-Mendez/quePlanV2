import { useState } from 'react';
import { IonIcon } from '@ionic/react';
import { imageOutline } from 'ionicons/icons';

interface PlaceThumbnailProps {
  url?: string | null;
  name: string;
  className?: string;
}

/** Miniatura real; el padre usa una key por lugar y URL para reiniciar los errores al cambiar de selección. */
export default function PlaceThumbnail({ url, name, className }: PlaceThumbnailProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={className}>
      {url && !failed ? (
        <img src={url} alt={`Fotografía de ${name}`} decoding="async"
          style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
          onError={() => setFailed(true)} />
      ) : (
        <span role="img" aria-label={`Fotografía no disponible de ${name}`}>
          <IonIcon icon={imageOutline} aria-hidden="true" />
        </span>
      )}
    </div>
  );
}
