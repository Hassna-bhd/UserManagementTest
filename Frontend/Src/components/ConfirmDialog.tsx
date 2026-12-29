import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

export default function ConfirmDialog({ message, onConfirm, onCancel }: { message: string; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="modal" onCancel={onCancel}>
      <p>{message}</p>
      <div className="actions mt-15">
        <button className="btn" onClick={onCancel}>{t("cancel")}</button>
        <button className="btn btn-danger" onClick={onConfirm}>{t("confirmAction")}</button>
      </div>
    </dialog>
  );
}
