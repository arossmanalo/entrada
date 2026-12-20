import { useCallback, useState } from 'react';
import { Check, Monitor, X } from 'lucide-react';
import { Skeleton } from '../../components/Skeleton';
import { errorMessage } from '../../api/errors';
import { photoUrl } from '../../api/extras';
import { approvePhoto, loadPhotos, rejectPhoto, setPhotosStatus, type PhotoRow } from '../../api/photos';
import { setWall } from '../../api/polls';
import { useResource } from '../../hooks/useResource';
import { useWallPing } from '../../hooks/useWallPing';
import { formatClock } from '../../lib/time';
import { useEventContext } from '../events/eventContext';
import './PhotosTab.css';

const PINGS = ['photos', 'wall_mode'];

export function PhotosTab() {
  const { event } = useEventContext();
  const load = useCallback(() => loadPhotos(event.id), [event.id]);
  const data = useResource(load);
  const { reload } = data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useWallPing(event.slug, PINGS, () => void reload());

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError: unknown) {
      setError(errorMessage(actionError));
    } finally {
      setBusy(false);
      await reload();
    }
  }

  if (data.data === null) {
    if (!data.error) return <Skeleton label="Loading photos…" />;
    return (
      <div className="notice notice--error" role="alert">
        <p>Couldn’t load photos. {data.error}</p>
        <button className="btn btn--small" type="button" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (data.data.kind === 'unavailable') {
    return (
      <div className="notice notice--warn">
        <p>
          The photo wall needs a database update. In Supabase, open the SQL Editor and run{' '}
          <code>supabase/migrations/0010_photos.sql</code> (and the other new scripts), then reload this page.
        </p>
      </div>
    );
  }

  const { photos, photosStatus, wallMode } = data.data;
  const pending = photos.filter((photo) => photo.status === 'pending');
  const approved = photos.filter((photo) => photo.status === 'approved');
  const isOpen = photosStatus === 'open';

  const card = (photo: PhotoRow) => (
    <li key={photo.id} className="photos__card">
      <img src={photoUrl(photo.path)} alt={photo.caption ?? `Photo from ${photo.guestName}`} loading="lazy" />
      <p className="photos__meta">
        {photo.caption ? <span className="photos__caption">{photo.caption}</span> : null}
        <span className="muted">
          {photo.guestName} · {formatClock(photo.uploadedAt, event.timezone)}
        </span>
      </p>
      <div className="photos__actions">
        {photo.status === 'pending' ? (
          <button className="btn btn--small btn--primary" type="button" disabled={busy} onClick={() => void act(() => approvePhoto(photo.id))}>
            <Check size={16} aria-hidden="true" /> Approve
          </button>
        ) : null}
        <button className="btn btn--small" type="button" disabled={busy} onClick={() => void act(() => rejectPhoto(photo))}>
          <X size={16} aria-hidden="true" /> {photo.status === 'approved' ? 'Take down' : 'Reject'}
        </button>
      </div>
    </li>
  );

  return (
    <div className="photos">
      <div className="photos__controls">
        <label className="check">
          <input
            type="checkbox"
            checked={isOpen}
            disabled={busy}
            onChange={(changeEvent) => void act(() => setPhotosStatus(event.id, changeEvent.target.checked ? 'open' : 'off'))}
          />
          <span>Let checked-in guests share photos from their phones</span>
        </label>
        {wallMode === 'photos' ? (
          <button className="btn btn--small" type="button" disabled={busy} onClick={() => void act(() => setWall(event.id, { mode: 'welcome', pollId: null }))}>
            Show arrivals instead
          </button>
        ) : (
          <button className="btn btn--small" type="button" disabled={busy} onClick={() => void act(() => setWall(event.id, { mode: 'photos', pollId: null }))}>
            <Monitor size={16} aria-hidden="true" /> Show photos on main screen
          </button>
        )}
      </div>
      <p className="muted">
        Nothing reaches the main screen until you approve it. Rejecting or taking down a photo deletes the file. Each guest can
        share up to 10 photos.
      </p>
      {error ? (
        <div className="notice notice--error" role="alert">
          {error}
        </div>
      ) : null}

      <section className="section" aria-labelledby="pending-title">
        <h2 id="pending-title">
          Waiting for approval <span className="serial">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="muted">{isOpen ? 'New photos from guests land here.' : 'Turn on photo sharing above to let guests send photos.'}</p>
        ) : (
          <ul className="photos__grid">{pending.map(card)}</ul>
        )}
      </section>

      <section className="section" aria-labelledby="approved-title">
        <h2 id="approved-title">
          On the wall <span className="serial">{approved.length}</span>
        </h2>
        {approved.length === 0 ? <p className="muted">Approved photos show here and cycle on the wall.</p> : <ul className="photos__grid">{approved.map(card)}</ul>}
      </section>
    </div>
  );
}
