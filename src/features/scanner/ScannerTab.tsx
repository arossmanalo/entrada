import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import { Camera, CameraOff } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { ticketCheckIn } from '../../api/public';
import { parseTicketToken } from '../../lib/tickets';
import { formatClock } from '../../lib/time';
import { useEventContext } from '../events/eventContext';
import './ScannerTab.css';

interface ScanOutcome {
  id: number;
  tone: 'ok' | 'warn' | 'error';
  title: string;
  detail: string;
}

/** Ignore the same code seen again within this window (the camera reads ~5 times a second). */
const REPEAT_WINDOW_MS = 4000;

export function ScannerTab() {
  const { event } = useEventContext();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const lastSeen = useRef<{ text: string; at: number } | null>(null);
  const inFlight = useRef(false);
  const nextId = useRef(1);
  const [running, setRunning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<ScanOutcome[]>([]);

  const handleScanRef = useRef<(text: string) => void>(() => undefined);
  useEffect(() => {
    handleScanRef.current = (text: string) => {
      const now = Date.now();
      if (lastSeen.current && lastSeen.current.text === text && now - lastSeen.current.at < REPEAT_WINDOW_MS) return;
      if (inFlight.current) return;
      lastSeen.current = { text, at: now };

      const push = (outcome: Omit<ScanOutcome, 'id'>) =>
        setOutcomes((current) => [{ ...outcome, id: nextId.current++ }, ...current].slice(0, 12));

      const token = parseTicketToken(text);
      if (!token) {
        push({ tone: 'error', title: 'Not an Entrada ticket', detail: 'This QR code isn’t a guest ticket.' });
        navigator.vibrate?.([80, 60, 80]);
        return;
      }
      inFlight.current = true;
      ticketCheckIn(event.id, token)
        .then((result) => {
          if (result.alreadyCheckedIn) {
            push({
              tone: 'warn',
              title: result.fullName,
              detail: `Already checked in at ${formatClock(result.checkedInAt, event.timezone)}.`,
            });
            navigator.vibrate?.([60, 40, 60]);
          } else {
            push({
              tone: 'ok',
              title: result.fullName,
              detail: result.groupLabel ? `Checked in · ${result.groupLabel}` : 'Checked in',
            });
            navigator.vibrate?.(120);
          }
        })
        .catch((scanError: unknown) => {
          push({ tone: 'error', title: 'Couldn’t check in', detail: errorMessage(scanError) });
        })
        .finally(() => {
          inFlight.current = false;
        });
    };
  });

  useEffect(() => {
    return () => {
      scannerRef.current?.destroy();
      scannerRef.current = null;
    };
  }, []);

  async function start() {
    const video = videoRef.current;
    if (!video) return;
    setCameraError(null);
    try {
      if (!(await QrScanner.hasCamera())) {
        setCameraError('No camera found on this device. Use a phone or a laptop with a webcam.');
        return;
      }
      scannerRef.current ??= new QrScanner(video, (result) => handleScanRef.current(result.data), {
        preferredCamera: 'environment',
        highlightScanRegion: true,
        maxScansPerSecond: 5,
        returnDetailedScanResult: true,
      });
      await scannerRef.current.start();
      setRunning(true);
    } catch (startError: unknown) {
      setCameraError(
        `The camera didn’t start (${errorMessage(startError)}). Allow camera access for this site in the browser settings, then try again.`,
      );
    }
  }

  function stop() {
    scannerRef.current?.stop();
    setRunning(false);
  }

  const latest = outcomes[0];

  return (
    <div className="scanner">
      <div className="scanner__camera">
        <video ref={videoRef} className="scanner__video" muted playsInline />
        {!running ? (
          <div className="scanner__idle">
            <p>Point the camera at a guest’s ticket QR code. Each scan checks them in.</p>
            <button className="btn btn--primary" type="button" onClick={() => void start()}>
              <Camera size={18} aria-hidden="true" />
              Start camera
            </button>
          </div>
        ) : null}
      </div>

      <div className="scanner__side">
        {cameraError ? (
          <div className="notice notice--error" role="alert">
            {cameraError}
          </div>
        ) : null}

        <div className={`scan-result scan-result--${latest?.tone ?? 'idle'}`} role="status" aria-live="assertive">
          {latest ? (
            <>
              <p className="scan-result__title">{latest.title}</p>
              <p>{latest.detail}</p>
            </>
          ) : (
            <p className="muted">Scan results appear here.</p>
          )}
        </div>

        {running ? (
          <button className="btn" type="button" onClick={stop}>
            <CameraOff size={18} aria-hidden="true" />
            Stop camera
          </button>
        ) : null}

        {outcomes.length > 1 ? (
          <div>
            <h2 className="scanner__recent-title">Earlier scans</h2>
            <ul className="scanner__recent">
              {outcomes.slice(1).map((outcome) => (
                <li key={outcome.id} className={`scanner__recent-item scanner__recent-item--${outcome.tone}`}>
                  <strong>{outcome.title}</strong> {outcome.detail}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className="muted scanner__help">
          No ticket? Find the guest by name in the Guests tab and press Check in.
        </p>
      </div>
    </div>
  );
}
