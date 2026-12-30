// =============================================================================
// useLiveAngle.js — shows the measured angle smoothly (React hook).
//   const live = useRef(null)            // the camera loop writes the newest angle here, or null
//   useLiveAngle(live, on, (angle, number) => { … })
// paint runs at the screen's own pace, not the model's, and writes straight to the
// page: the number and the slider move without React redrawing the whole screen.
//   angle  -> smooth, for a position;  number -> whole degrees, for text
//   both null as soon as the angle can't be measured. Nothing is guessed in between,
//   and the next measured angle is shown where it is, not glided to.
// Only for showing (see smoothing.js).
// =============================================================================

import { useEffect, useRef } from 'react'
import { display } from './smoothing'

export function useLiveAngle(live, on, paint) {
  const paintRef = useRef(paint)
  useEffect(() => { paintRef.current = paint })
  useEffect(() => {
    paintRef.current(null, null)
    if (!on) return
    let raf, follow = null, number, version
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      const target = live.current
      if (target == null) {
        if (follow) { follow = null; paintRef.current(null, null) }
        return
      }
      if (!follow || version !== display.version) { follow = display.follower(); number = display.number(); version = display.version }
      const angle = follow(target, now)
      paintRef.current(angle, number(angle))
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [live, on])
}
