"use client";

import { toast, Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
  XIcon,
} from "lucide-react";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      closeButton
      duration={4500}
      gap={10}
      visibleToasts={3}
      // Clear the consent bar, but stay on screen when zoom makes it tall.
      offset={{
        bottom:
          "min(calc(24px + var(--consent-height, 0px)), calc(100dvh - 190px))",
      }}
      mobileOffset={{
        bottom:
          "min(calc(max(16px, env(safe-area-inset-bottom)) + var(--consent-height, 0px)), calc(100dvh - 190px))",
      }}
      icons={{
        success: <CircleCheckIcon size={18} strokeWidth={2.2} />,
        info: <InfoIcon size={18} strokeWidth={2.2} />,
        warning: <TriangleAlertIcon size={18} strokeWidth={2.2} />,
        error: <OctagonXIcon size={18} strokeWidth={2.2} />,
        loading: <Loader2Icon className="animate-spin" size={18} />,
        close: <XIcon size={14} strokeWidth={2.2} />,
      }}
      style={
        {
          // Sonner centres the list on this width, so toasts must match it.
          "--width": "min(410px, calc(100vw - 32px))",
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: "ปิดการแจ้งเตือน / Dismiss notification",
        classNames: {
          toast: "cn-toast",
          title: "cn-toast-title",
          description: "cn-toast-description",
          content: "cn-toast-content",
          icon: "cn-toast-icon",
          closeButton: "cn-toast-close",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
