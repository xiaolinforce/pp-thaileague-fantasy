"use client";

import { Pause, Play } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import styles from "./news.module.css";

type MotionGroup = {
  paused: boolean;
  pause: () => void;
  resume: () => void;
  onResume: (play: () => void) => () => void;
};

const NewsMotionContext = createContext<MotionGroup | null>(null);

export function NewsMotionGroup({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(false);
  const players = useRef(new Set<() => void>());
  const pause = useCallback(() => setPaused(true), []);
  const onResume = useCallback((play: () => void) => {
    const current = players.current;
    current.add(play);
    return () => {
      current.delete(play);
    };
  }, []);

  function resume() {
    setPaused(false);
    // Call play during the gesture for browsers that block autoplay.
    for (const play of players.current) play();
  }

  return (
    <NewsMotionContext.Provider value={{ paused, pause, resume, onResume }}>
      {children}
    </NewsMotionContext.Provider>
  );
}

export function useNewsMotionGroup() {
  return useContext(NewsMotionContext);
}

export function NewsMotionGroupButton({
  language,
}: {
  language: InterfaceLanguage;
}) {
  const group = useNewsMotionGroup();
  if (!group) return null;

  const thai = language === "th";
  const action = group.paused
    ? thai
      ? "เล่นภาพเคลื่อนไหวข่าวทั้งหมด"
      : "Play all moving news images"
    : thai
      ? "หยุดภาพเคลื่อนไหวข่าวทั้งหมด"
      : "Pause all moving news images";
  const Icon = group.paused ? Play : Pause;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-lg"
      className={`size-11 ${styles.motionGroupButton}`}
      aria-label={action}
      onClick={group.paused ? group.resume : group.pause}
    >
      <Icon className="size-5" aria-hidden="true" />
    </Button>
  );
}
