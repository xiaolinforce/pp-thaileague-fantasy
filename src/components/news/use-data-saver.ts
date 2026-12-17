"use client";

import { useSyncExternalStore } from "react";

// Network Information is Chromium-only; other browsers report no preference.
type NetworkInformation = EventTarget & {
  saveData?: boolean;
  effectiveType?: string;
};

function getConnection() {
  return (navigator as Navigator & { connection?: NetworkInformation })
    .connection;
}

function subscribe(update: () => void) {
  const connection = getConnection();
  connection?.addEventListener("change", update);
  return () => connection?.removeEventListener("change", update);
}

function getSnapshot() {
  const connection = getConnection();
  return Boolean(
    connection &&
    (connection.saveData ||
      connection.effectiveType === "slow-2g" ||
      connection.effectiveType === "2g"),
  );
}

function getServerSnapshot() {
  return false;
}

/** Whether the reader asked to save data or is on a 2G-class connection. */
export function useDataSaver() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
