import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string };

const Field = forwardRef<HTMLInputElement, Props>(({ label, error, type = "text", ...rest }, ref) => {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const secret = type === "password";
  return (
    <div>
      <label className="label" htmlFor={rest.name}>{label}</label>
      <div className="password-wrap">
        <input id={rest.name} ref={ref} className="input" type={secret && show ? "text" : type} aria-invalid={!!error} {...rest} />
        {secret && <button type="button" className="eye-btn" onClick={() => setShow(!show)}>{t(show ? "hide" : "show")}</button>}
      </div>
      {error && <p className="error-box" role="alert">{t(error)}</p>}
    </div>
  );
});
export default Field;
