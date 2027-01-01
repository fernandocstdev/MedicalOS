import { useCallback, useEffect, useId, useRef, useState } from 'react';

/**
 * Un apartado que se lee y se edita en el mismo lugar. Al abrir, el foco va al formulario (`formRef`);
 * al cerrar, regresa al botón que lo abrió (`triggerId`).
 */
export function useEditing() {
  const triggerId = useId();
  const [editing, setEditing] = useState(false);
  const wasEditing = useRef(false);
  const formRef = useCallback((form: HTMLElement | null) => form?.focus(), []);
  const open  = () => setEditing(true);
  const close = () => setEditing(false);

  useEffect(() => {
    if (wasEditing.current && !editing) document.getElementById(triggerId)?.focus();
    wasEditing.current = editing;
  }, [editing, triggerId]);

  return { editing, open, close, triggerId, formRef };
}
