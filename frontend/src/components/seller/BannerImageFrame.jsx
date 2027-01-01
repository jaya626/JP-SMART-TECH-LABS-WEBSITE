import { useRef } from "react";
import { frameLayout, moveView } from "../../utils/bannerImage";

const percent = (value) => `${value * 100}%`;
const ARROWS = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] };

// The banner picture in its frame. Drag it, or use the arrow keys, to choose
// the part that shows. picture: { src, ratio }, view: see utils/bannerImage.
function BannerImageFrame({ picture, view, onMove, label }) {
  const dragRef = useRef(null);
  const layout = frameLayout(picture.ratio, view);
  const cors = picture.src.startsWith("blob:") ? undefined : "anonymous";

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerMove = (event) => {
    const from = dragRef.current;
    if (!from) return;
    const box = event.currentTarget.getBoundingClientRect();
    dragRef.current = { x: event.clientX, y: event.clientY };
    const moveX = (event.clientX - from.x) / box.width;
    const moveY = (event.clientY - from.y) / box.height;
    onMove((current) => moveView(picture.ratio, current, moveX, moveY));
  };

  const stop = () => {
    dragRef.current = null;
  };

  const onKeyDown = (event) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    onMove((current) => moveView(picture.ratio, current, ...step));
  };

  return (
    <div
      className="banner-frame"
      role="group"
      tabIndex={0}
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={onKeyDown}
    >
      {(layout.width < 0.999 || layout.height < 0.999) && (
        <img className="banner-frame-blur" src={picture.src} crossOrigin={cors} alt="" draggable={false} />
      )}
      <img
        src={picture.src}
        crossOrigin={cors}
        alt=""
        draggable={false}
        style={{
          width: percent(layout.width),
          height: percent(layout.height),
          left: percent(layout.left),
          top: percent(layout.top),
        }}
      />
    </div>
  );
}

export default BannerImageFrame;
