import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

const ZOOM_LEVELS = [1, 1.5, 2, 2.5];

/**
 * Reusable responsive Biology diagram viewer with a crisp light-paper frame
 * (preserves readability of scanned labels/arrows in both light & dark themes)
 * and a native modal <dialog> lightbox with zoom + pan for small mobile labels.
 */
export function DiagramFigure({ image = null, images = null, alt = 'Question diagram' }) {
  const figList = useMemo(() => {
    const out = [];
    const seen = new Set();
    const push = (src) => {
      if (typeof src === 'string' && src.trim() && !seen.has(src.trim())) {
        seen.add(src.trim());
        out.push(src.trim());
      }
    };
    if (Array.isArray(images)) images.forEach(push);
    push(image);
    return out;
  }, [image, images]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [zoomIdx, setZoomIdx] = useState(0);
  const dialogRef = useRef(null);
  const titleId = useId();

  // Light-dismiss fallback for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return undefined;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e) => { pressedOutside = isOutside(e); };
    const onUp = (e) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [figList.length]);

  if (figList.length === 0) return null;

  const safeIdx = Math.min(activeIdx, figList.length - 1);
  const zoom = ZOOM_LEVELS[zoomIdx];

  const openZoom = (idx) => {
    setActiveIdx(idx);
    setZoomIdx(0);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };

  const closeZoom = () => {
    const dialog = dialogRef.current;
    if (dialog && dialog.open) dialog.close();
  };

  return (
    <div className={`diagram-group${figList.length > 1 ? ' diagram-group-multi' : ''}`}>
      {figList.map((src, idx) => (
        <figure key={src} className="diagram-card">
          <button
            type="button"
            className="diagram-trigger"
            onClick={() => openZoom(idx)}
            aria-label={`Zoom diagram${figList.length > 1 ? ` ${idx + 1} of ${figList.length}` : ''}`}
          >
            <img
              src={src}
              alt={figList.length > 1 ? `${alt} (${idx + 1} of ${figList.length})` : alt}
              className="diagram-img"
              loading="lazy"
              decoding="async"
            />
          </button>
          <figcaption className="diagram-caption-row">
            <span className="diagram-label">
              {figList.length > 1 ? `Figure ${idx + 1} of ${figList.length}` : 'Tap diagram to zoom'}
            </span>
            <button
              type="button"
              className="btn btn-soft btn-sm diagram-zoom-btn"
              onClick={() => openZoom(idx)}
              aria-label={`Open full-size view of diagram${figList.length > 1 ? ` ${idx + 1}` : ''}`}
            >
              <Maximize2 size={14} aria-hidden="true" />
              <span>Zoom</span>
            </button>
          </figcaption>
        </figure>
      ))}

      <dialog
        ref={dialogRef}
        className="diagram-dialog"
        aria-labelledby={titleId}
        closedby="any"
      >
        <div className="diagram-dialog-head">
          <h1 id={titleId} className="diagram-dialog-title">
            {figList.length > 1 ? `Diagram ${safeIdx + 1} of ${figList.length}` : 'Diagram Viewer'}
          </h1>
          <div className="diagram-dialog-controls">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={zoomIdx <= 0}
              onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
              aria-label="Zoom out"
            >
              <ZoomOut size={15} aria-hidden="true" />
            </button>
            <span className="tnum diagram-zoom-readout">
              {zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`}
            </span>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={zoomIdx >= ZOOM_LEVELS.length - 1}
              onClick={() => setZoomIdx((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))}
              aria-label="Zoom in"
            >
              <ZoomIn size={15} aria-hidden="true" />
            </button>
            {zoomIdx > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setZoomIdx(0)}
                aria-label="Reset zoom"
              >
                <RotateCcw size={15} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={closeZoom}
              aria-label="Close diagram viewer"
              autoFocus
            >
              <X size={16} aria-hidden="true" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="diagram-dialog-stage">
          <div
            className="diagram-dialog-canvas"
            style={zoom > 1 ? { inlineSize: `${zoom * 100}%`, maxInlineSize: 'none' } : undefined}
          >
            <img
              src={figList[safeIdx]}
              alt={figList.length > 1 ? `${alt} (${safeIdx + 1} of ${figList.length})` : alt}
              className={`diagram-dialog-img${zoom === 1 ? ' fit' : ''}`}
            />
          </div>
        </div>

        {figList.length > 1 && (
          <div className="diagram-dialog-foot">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={safeIdx <= 0}
              onClick={() => { setActiveIdx((i) => Math.max(0, i - 1)); setZoomIdx(0); }}
            >
              <ChevronLeft size={15} aria-hidden="true" />
              <span>Previous figure</span>
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={safeIdx >= figList.length - 1}
              onClick={() => { setActiveIdx((i) => Math.min(figList.length - 1, i + 1)); setZoomIdx(0); }}
            >
              <span>Next figure</span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </dialog>
    </div>
  );
}
