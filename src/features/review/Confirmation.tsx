import { useId, useRef, useState } from "react";

type Confirmation = {
  title: string;
  message: string;
  action: string;
  destructive?: boolean;
};

export function useConfirmation() {
  const id = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const resolve = useRef<((accepted: boolean) => void) | null>(null);
  const [options, setOptions] = useState<Confirmation | null>(null);

  function ask(options: Confirmation) {
    if (resolve.current) return Promise.resolve(false);
    return new Promise<boolean>(done => {
      resolve.current = done;
      setOptions(options);
    });
  }

  function finish(accepted: boolean) {
    modal.current?.close();
    resolve.current?.(accepted);
    resolve.current = null;
    setOptions(null);
  }

  const confirmation = options && (
    <dialog className="accountPanel confirmation" ref={element => {
      modal.current = element;
      if (element && !element.open) element.showModal();
    }} aria-labelledby={id} aria-describedby={id+"-description"}
      onCancel={event => { event.preventDefault(); finish(false); }}>
      <div className="confirmationHeading">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>
        </svg>
        <h2 id={id}>{options.title}</h2>
      </div>
      <p id={id+"-description"}>{options.message}</p>
      <div className="confirmationActions">
        <button type="button" className="outline" onClick={() => finish(false)}>Cancel</button>
        <button type="button" className={options.destructive ? "primary destructive" : "primary"}
          onClick={() => finish(true)}>{options.action}</button>
      </div>
    </dialog>
  );
  return { ask, confirmation };
}
