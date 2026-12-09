import { Trash } from "@phosphor-icons/react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle, AlertDialogTrigger } from "@/components/shadcn/alert-dialog";
import { DANGER_BTN, DANGER_ICON_BTN, TOOL_BTN } from "./buttons";
import Tip from "./Tip";

/** Red trash button. With `confirm` it asks first in a proper dialog (accessible, keyboard friendly), otherwise it deletes straight away. */
export default function DeleteButton({ label, onDelete, confirm }: { label: string; onDelete: () => void; confirm?: { title: string; body: string } }) {
  const icon = <Trash className="size-[18px]" aria-hidden />;
  if (!confirm) return <Tip label="Delete"><button type="button" className={DANGER_ICON_BTN} onClick={onDelete} aria-label={label}>{icon}</button></Tip>;
  return (
    <AlertDialog>
      <Tip label="Delete"><AlertDialogTrigger asChild><button type="button" className={DANGER_ICON_BTN} aria-label={label}>{icon}</button></AlertDialogTrigger></Tip>
      <AlertDialogContent>
        <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
        <AlertDialogDescription>{confirm.body}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel className={TOOL_BTN}>Keep it</AlertDialogCancel>
          <AlertDialogAction className={DANGER_BTN} onClick={onDelete}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
