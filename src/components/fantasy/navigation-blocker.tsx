"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/fantasy/i18n";

type NavigationEvent = {
  preventDefault: () => void;
};

type NavigationBlockerContextValue = {
  isBlocked: boolean;
  updateBlocker: (id: string, blocked: boolean) => void;
  requestNavigation: (event: NavigationEvent, href: string) => boolean;
};

const NavigationBlockerContext =
  createContext<NavigationBlockerContextValue | null>(null);

export function NavigationBlockerProvider({
  children,
}: {
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { translate } = useLanguage();
  const [blockers, setBlockers] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const isBlocked = blockers.size > 0;
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // One editor finishing a save must not release another editor's draft.
  const updateBlocker = useCallback((id: string, blocked: boolean) => {
    setBlockers((current) => {
      if (current.has(id) === blocked) return current;
      const next = new Set(current);
      if (blocked) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const requestNavigation = useCallback(
    (event: NavigationEvent, href: string) => {
      if (!isBlocked) return true;
      event.preventDefault();
      setPendingHref(href);
      return false;
    },
    [isBlocked],
  );

  const value = useMemo(
    () => ({ isBlocked, updateBlocker, requestNavigation }),
    [isBlocked, requestNavigation, updateBlocker],
  );

  const leavePage = () => {
    if (!pendingHref) return;
    router.push(pendingHref);
    setPendingHref(null);
  };

  return (
    <NavigationBlockerContext.Provider value={value}>
      {children}
      <Dialog
        open={pendingHref !== null}
        onOpenChange={(open) => !open && setPendingHref(null)}
      >
        <DialogContent
          mobileLayout="center"
          className="product-dialog"
          closeLabel={translate("ปิด")}
        >
          <DialogHeader>
            <DialogTitle>
              {translate("ยังไม่ได้บันทึกการเปลี่ยนแปลง")}
            </DialogTitle>
            <DialogDescription>
              {translate(
                pathname.startsWith("/admin/")
                  ? "ข้อมูลที่แก้ไขจะหายไป หากออกจากหน้านี้โดยไม่บันทึก"
                  : "การเปลี่ยนแปลงทีมของคุณจะหายไป หากออกจากหน้านี้โดยไม่บันทึก",
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="modal-actions border-t-0">
            <DialogClose render={<Button variant="outline" />}>
              {translate("อยู่หน้านี้ต่อ")}
            </DialogClose>
            <Button variant="destructive" onClick={leavePage}>
              {translate("ออกจากหน้านี้")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </NavigationBlockerContext.Provider>
  );
}

export function useNavigationBlocker() {
  const context = useContext(NavigationBlockerContext);
  const id = useId();
  const update = context?.updateBlocker;
  const setNavigationBlocked = useCallback(
    (blocked: boolean) => update?.(id, blocked),
    [id, update],
  );
  useEffect(() => () => setNavigationBlocked(false), [setNavigationBlocked]);
  if (!context) {
    throw new Error(
      "useNavigationBlocker must be used within NavigationBlockerProvider",
    );
  }
  return {
    isBlocked: context.isBlocked,
    requestNavigation: context.requestNavigation,
    setNavigationBlocked,
  };
}
