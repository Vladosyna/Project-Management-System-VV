// D-77: scan the QR codes of the devices one after another with the camera of the phone or computer, or read them from photos.
// Each code is counted once.
import { useEffect, useRef, useState } from 'react';
import { Button, FormMessage, useI18n } from '@ocs/ui';
import { FRAME_SIDE, loadQrReader, middleOf, pixelsOf, readPhoto } from '../qr-reader.ts';

/** `onCode` answers false when the code is in the list already. */
type OnCode = (code: string) => boolean;

export function QrScanner(props: { onCode: OnCode }) {
  const { t } = useI18n();
  const [on, setOn] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const take = (code: string) => {
    const added = props.onCode(code);
    setMessage({ tone: 'ok', text: t(added ? 'scanner.added' : 'scanner.again', { code }) });
  };
  const readPhotos = async (files: readonly File[]) => {
    const read = await loadQrReader();
    const without: string[] = [];
    for (const file of files) {
      const image = await createImageBitmap(file).catch(() => null);
      const code = image && readPhoto(read, image);
      if (code) take(code);
      else without.push(file.name);
    }
    if (without.length > 0)
      setMessage({ tone: 'error', text: t('scanner.nothing', { files: without.join(', ') }) });
  };
  return (
    <div className="ocs-stack">
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            setMessage(null);
            setOn(!on);
          }}
        >
          {t(on ? 'scanner.stop' : 'scanner.start')}
        </Button>
      </div>
      {on ? (
        <Camera
          onCode={take}
          onRefused={() => {
            setOn(false);
            setMessage({ tone: 'error', text: t('scanner.refused') });
          }}
        />
      ) : null}
      <label className="ocs-field">
        <span className="ocs-field__label">{t('scanner.photos')}</span>
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            const files = [...(e.currentTarget.files ?? [])];
            e.currentTarget.value = '';
            void readPhotos(files);
          }}
        />
      </label>
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
    </div>
  );
}

function Camera(props: { onCode: (code: string) => void; onRefused: () => void }) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef(props);
  useEffect(() => {
    handlers.current = props;
  });
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const stop = () => {
      stream?.getTracks().forEach((track) => {
        track.stop();
      });
    };
    const start = async () => {
      const [read, camera] = await Promise.all([
        loadQrReader(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 } },
          audio: false,
        }),
      ]);
      stream = camera;
      const view = video.current;
      if (stopped || !view) {
        stop();
        return;
      }
      view.srcObject = camera;
      await view.play();
      const canvas = document.createElement('canvas');
      let last: string | null = null;
      let middle = false;
      const look = () => {
        const [width, height] = [view.videoWidth, view.videoHeight];
        middle = !middle;
        const part = middle ? middleOf(width, height) : { x: 0, y: 0, width, height };
        const pixels = pixelsOf(canvas, view, part, FRAME_SIDE);
        const code = pixels && read(pixels.data, pixels.width, pixels.height);
        // The same label stays in front of the camera for many frames: it is said once.
        if (code && code !== last) {
          last = code;
          handlers.current.onCode(code);
        }
        timer = window.setTimeout(look, 120);
      };
      look();
    };
    start().catch(() => {
      if (!stopped) handlers.current.onRefused();
    });
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stop();
    };
  }, []);
  return <video ref={video} className="ocs-scanner" aria-label={t('scanner.view')} muted playsInline />;
}
