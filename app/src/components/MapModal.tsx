import { useRef } from 'react';
import type { MapState } from '../map';
import { useFocusTrap } from '../useFocusTrap';
import { MapPanel } from './MapPanel';

interface MapModalProps {
  open: boolean;
  map: MapState;
  currentRoom: string;
  onClear: () => void;
  onClose: () => void;
}

export function MapModal({ open, map, currentRoom, onClear, onClose }: MapModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(open, ref);
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        className="modal map-modal"
        role="dialog"
        aria-modal="true"
        aria-label="地图"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-body">
          <button
            type="button"
            className="drawer-close map-modal-close"
            onClick={onClose}
            aria-label="关闭地图"
          >
            ×
          </button>
          <MapPanel map={map} currentRoom={currentRoom} onClear={onClear} />
        </div>
      </div>
    </div>
  );
}
