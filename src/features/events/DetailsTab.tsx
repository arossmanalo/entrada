import { useState } from 'react';
import { useNavigate } from 'react-router';
import { deleteEvent, updateEvent } from '../../api/events';
import { uploadAsset } from '../../api/storage';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ImageField } from '../../components/ImageField';
import { SignInSection } from '../tickets/SignInSection';
import { EventForm, type EventDetails } from './EventForm';
import { useEventContext } from './eventContext';

export function DetailsTab() {
  const { event, replaceEvent } = useEventContext();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSave(details: EventDetails) {
    replaceEvent(await updateEvent(event.id, details));
  }

  async function saveAsset(kind: 'logo' | 'banner', path: string | null) {
    replaceEvent(await updateEvent(event.id, kind === 'logo' ? { logoPath: path } : { bannerPath: path }));
  }

  return (
    <div className="tab-body">
      <section className="section">
        <h2>Details</h2>
        <EventForm initial={event} isNew={false} submitLabel="Save details" onSubmit={handleSave} />
      </section>

      <SignInSection event={event} />

      <section className="section">
        <h2>Branding</h2>
        <div className="branding-row">
          <ImageField
            label="Logo"
            hint="Square works best. Shown on the check-in page and wall."
            path={event.logoPath}
            onUpload={async (file) => saveAsset('logo', await uploadAsset(event.id, 'logo', file))}
            onRemove={() => saveAsset('logo', null)}
          />
          <div className="branding-row__wide">
            <ImageField
              label="Banner"
              hint="Wide image across the top of the check-in page and the wall."
              path={event.bannerPath}
              aspect="wide"
              onUpload={async (file) => saveAsset('banner', await uploadAsset(event.id, 'banner', file))}
              onRemove={() => saveAsset('banner', null)}
            />
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Delete event</h2>
        <p className="muted">Removes the event with its guest list, check-ins, prizes and winners. This can’t be undone.</p>
        <div>
          <button className="btn btn--danger" type="button" onClick={() => setConfirmDelete(true)}>
            Delete this event
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this event?"
        confirmLabel="Delete event"
        typeToConfirm={event.name}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteEvent(event.id);
          navigate('/admin');
        }}
      >
        <p>
          Everything recorded for <strong>{event.name}</strong> will be deleted permanently. Export the attendance and
          winners first if you need them.
        </p>
      </ConfirmDialog>
    </div>
  );
}
