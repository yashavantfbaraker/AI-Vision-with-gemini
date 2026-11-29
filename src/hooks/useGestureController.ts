import { useRef, useState } from "react";
import type React from "react";

interface GestureOptions {
  longPressMs: number;
  emergencyHoldMs?: number;
  moveCancelPx?: number;
  doubleTapMs?: number;
  onLongPressStart: () => void;
  onLongPressRelease: () => void;
  onEmergencyHold: () => void;
  onSingleTap: () => void;
  onDoubleTap: () => void;
}

export function useGestureController(options: GestureOptions) {
  const emergencyHoldMs = options.emergencyHoldMs ?? 2000;
  const moveCancelPx = options.moveCancelPx ?? 20;
  const doubleTapMs = options.doubleTapMs ?? 320;

  const [isPressing, setIsPressing] = useState(false);
  const [longPressActive, setLongPressActive] = useState(false);

  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const emergencyTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTapAtRef = useRef<number>(0);

  const longPressTriggeredRef = useRef(false);
  const emergencyTriggeredRef = useRef(false);
  const movedTooFarRef = useRef(false);

  const clearPressTimers = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (emergencyTimerRef.current !== null) {
      window.clearTimeout(emergencyTimerRef.current);
      emergencyTimerRef.current = null;
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // Allow interactive buttons/inputs inside the gesture surface to function normally
    // unless the user explicitly holds on the background gesture pad or "Hold to Talk"
    const target = e.target as HTMLElement;
    if (target.closest("[data-no-gesture='true']")) {
      return;
    }

    if (e.button !== 0 && e.pointerType === "mouse") return;

    pointerIdRef.current = e.pointerId;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    longPressTriggeredRef.current = false;
    emergencyTriggeredRef.current = false;
    movedTooFarRef.current = false;
    setIsPressing(true);
    setLongPressActive(false);

    clearPressTimers();

    longPressTimerRef.current = window.setTimeout(() => {
      if (!movedTooFarRef.current) {
        longPressTriggeredRef.current = true;
        setLongPressActive(true);
        options.onLongPressStart();
      }
    }, options.longPressMs);

    emergencyTimerRef.current = window.setTimeout(() => {
      if (!movedTooFarRef.current) {
        emergencyTriggeredRef.current = true;
        options.onEmergencyHold();
      }
    }, emergencyHoldMs);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (pointerIdRef.current !== e.pointerId || !startPosRef.current) return;
    const dx = e.clientX - startPosRef.current.x;
    const dy = e.clientY - startPosRef.current.y;
    const distance = Math.hypot(dx, dy);

    if (distance > moveCancelPx) {
      movedTooFarRef.current = true;
      clearPressTimers();
      setIsPressing(false);
      if (longPressTriggeredRef.current && !emergencyTriggeredRef.current) {
        longPressTriggeredRef.current = false;
        setLongPressActive(false);
        options.onLongPressRelease();
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    startPosRef.current = null;
    clearPressTimers();
    setIsPressing(false);
    setLongPressActive(false);

    if (cancelled || movedTooFarRef.current) {
      if (longPressTriggeredRef.current && !emergencyTriggeredRef.current) {
        options.onLongPressRelease();
      }
      return;
    }

    if (emergencyTriggeredRef.current) {
      // Emergency mode already fired at 2000ms
      return;
    }

    if (longPressTriggeredRef.current) {
      options.onLongPressRelease();
      return;
    }

    // Short press (< longPressMs): evaluate Single Tap vs Double Tap
    const now = Date.now();
    if (now - lastTapAtRef.current <= doubleTapMs) {
      lastTapAtRef.current = 0;
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      options.onDoubleTap();
    } else {
      lastTapAtRef.current = now;
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        options.onSingleTap();
      }, doubleTapMs);
    }
  };

  const gestureProps = {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => finishPointer(e, false),
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => finishPointer(e, true),
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => e.preventDefault(),
  };

  return {
    gestureProps,
    isPressing,
    longPressActive,
  };
}
