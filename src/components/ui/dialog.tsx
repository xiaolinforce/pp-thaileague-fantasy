"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { XIcon } from "lucide-react";
import {
  modalContentClassName,
  modalDescriptionClassName,
  modalFooterClassName,
  modalHeaderClassName,
  modalOverlayClassName,
  modalTitleClassName,
} from "@/components/ui/modal-styles";

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(modalOverlayClassName, className)}
      {...props}
    />
  );
}

type DialogContentProps = DialogPrimitive.Popup.Props &
  (
    | {
        mobileLayout: "sheet";
        showCloseButton?: true;
        closeLabel: string;
        closeClassName?: string;
        sheetFooter?: React.ReactNode;
        sheetOnTablet?: boolean;
      }
    | ({
        mobileLayout?: "center";
        closeClassName?: never;
        sheetFooter?: never;
        sheetOnTablet?: never;
      } & (
        | { showCloseButton?: boolean; closeLabel: string }
        | { showCloseButton: false; closeLabel?: string }
      ))
  );

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel,
  closeClassName,
  mobileLayout,
  sheetFooter,
  sheetOnTablet,
  ...props
}: DialogContentProps) {
  const isSheet = mobileLayout === "sheet";
  const tabletLayout = sheetOnTablet ? "sheet" : undefined;
  const backdrop = React.useRef<HTMLDivElement>(null);
  const closeButton = React.useRef<HTMLButtonElement>(null);
  const drag = React.useRef<{
    pointerId: number;
    startY: number;
    startTime: number;
  } | null>(null);

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: event.timeStamp,
    };
    event.currentTarget.parentElement?.setAttribute("data-dragging", "");
    backdrop.current?.setAttribute("data-dragging", "");
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    const panel = event.currentTarget.parentElement;
    if (!panel || gesture?.pointerId !== event.pointerId) return;
    const offset = Math.max(0, event.clientY - gesture.startY);
    panel.style.setProperty("--sheet-offset", `${offset}px`);
    backdrop.current?.style.setProperty(
      "--sheet-opacity",
      String(Math.max(0, 1 - offset / panel.offsetHeight)),
    );
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    const panel = event.currentTarget.parentElement;
    if (!panel || gesture?.pointerId !== event.pointerId) return;
    drag.current = null;
    const distance = event.clientY - gesture.startY;
    const speed = distance / Math.max(1, event.timeStamp - gesture.startTime);
    const dismissed =
      event.type === "pointerup" &&
      (distance >= Math.min(96, panel.offsetHeight / 4) ||
        (distance >= 32 && speed >= 0.55));
    panel.removeAttribute("data-dragging");
    backdrop.current?.removeAttribute("data-dragging");
    if (dismissed) closeButton.current?.click();
    panel.style.removeProperty("--sheet-offset");
    backdrop.current?.style.removeProperty("--sheet-opacity");
  }

  return (
    <DialogPortal>
      <DialogOverlay
        ref={backdrop}
        data-mobile-layout={mobileLayout}
        data-tablet-layout={tabletLayout}
      />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        data-mobile-layout={mobileLayout}
        data-tablet-layout={tabletLayout}
        className={cn(modalContentClassName, className)}
        {...props}
      >
        {isSheet ? (
          <>
            <div
              data-slot="dialog-sheet-handle"
              aria-hidden="true"
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onLostPointerCapture={endDrag}
            />
            <div data-slot="dialog-sheet-body">{children}</div>
            {sheetFooter}
          </>
        ) : (
          children
        )}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            ref={closeButton}
            render={
              <Button
                variant="ghost"
                className={cn("absolute top-2 right-2", closeClassName)}
                size="icon-sm"
              />
            }
          >
            <XIcon aria-hidden="true" />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(modalHeaderClassName, className)}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(modalFooterClassName, className)}
      {...props}
    >
      {children}
    </div>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(modalTitleClassName, className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(modalDescriptionClassName, className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
