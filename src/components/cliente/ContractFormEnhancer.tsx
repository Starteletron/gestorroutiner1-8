import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Ponte temporária para a tela de Contratos (/cliente/contratos).
 *
 * O arquivo da página (ClienteContratos.tsx) não é entregue ao editor, então este
 * componente injeta, em tempo de execução, a barra de pesquisa de clientes e a
 * busca de serviços/produtos dentro do formulário de contrato já existente.
 * Assim que a página passar a usar ContractCustomersPicker/ContractItemCombobox,
 * este componente pode ser removido sem impacto.
 */

const MARK = "data-lov3-contract-search";

function normalize(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function onlyDigits(value: string): string {
  return (value || "").replace(/\D/g, "");
}

function findTextElement(root: ParentNode, text: string): HTMLElement | null {
  const target = normalize(text);
  const nodes = root.querySelectorAll<HTMLElement>("label, span, p, div, h3, h4");
  let best: HTMLElement | null = null;
  nodes.forEach((el) => {
    if (el.children.length > 0) return;
    const value = normalize(el.textContent || "");
    if (!value) return;
    if (value === target || (value.includes(target) && value.length <= target.length + 4)) {
      if (!best || value.length < normalize(best.textContent || "").length) best = el;
    }
  });
  return best;
}

function buildSearchBox(placeholder: string, onInput: (term: string) => void): HTMLDivElement {
  const wrap = document.createElement("div");
  wrap.setAttribute(MARK, "1");
  wrap.style.cssText = "position:relative;margin:6px 0;";

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = placeholder;
  input.style.cssText =
    "width:100%;height:34px;border-radius:8px;border:1px solid hsl(var(--border));background:hsl(var(--background));color:hsl(var(--foreground));padding:0 30px 0 10px;font-size:13px;outline:none;";
  input.addEventListener("input", () => onInput(input.value));

  const clear = document.createElement("button");
  clear.type = "button";
  clear.textContent = "×";
  clear.setAttribute("aria-label", "Limpar pesquisa");
  clear.style.cssText =
    "position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:hsl(var(--muted-foreground));font-size:18px;line-height:1;cursor:pointer;padding:2px 6px;";
  clear.addEventListener("click", () => {
    input.value = "";
    onInput("");
    input.focus();
  });

  wrap.appendChild(input);
  wrap.appendChild(clear);
  return wrap;
}

function enhanceCustomers(dialog: HTMLElement) {
  if (dialog.querySelector(`[${MARK}="customers"]`)) return;
  const label = findTextElement(dialog, "Clientes relacionados");
  if (!label) return;

  const checkboxes = Array.from(dialog.querySelectorAll<HTMLElement>('[role="checkbox"]'));
  if (checkboxes.length === 0) return;

  // Sobe até o container com rolagem que agrupa as caixas de seleção.
  let list: HTMLElement | null = checkboxes[0].parentElement;
  while (list && list !== dialog) {
    const style = window.getComputedStyle(list);
    if (/(auto|scroll)/.test(style.overflowY) || list.scrollHeight > list.clientHeight + 4) break;
    list = list.parentElement;
  }
  if (!list || list === dialog) list = checkboxes[0].parentElement?.parentElement || null;
  if (!list) return;

  const rows = Array.from(list.children) as HTMLElement[];
  const box = buildSearchBox("Pesquisar cliente por nome ou CPF/CNPJ...", (value) => {
    const term = normalize(value);
    const digits = onlyDigits(value);
    rows.forEach((row) => {
      if (!term && !digits) {
        row.style.display = "";
        return;
      }
      const text = normalize(row.textContent || "");
      const rowDigits = onlyDigits(row.textContent || "");
      const match = text.includes(term) || (digits.length > 0 && rowDigits.includes(digits));
      row.style.display = match ? "" : "none";
    });
  });
  box.setAttribute(MARK, "customers");
  list.parentElement?.insertBefore(box, list);
}

function enhanceSelects() {
  // Só age quando há um diálogo aberto (formulário de contrato).
  if (!document.querySelector('[role="dialog"]')) return;
  const listboxes = Array.from(document.querySelectorAll<HTMLElement>('[role="listbox"]'));
  listboxes.forEach((listbox) => {
    if (listbox.parentElement?.querySelector(`[${MARK}="select"]`)) return;
    const options = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'));
    if (options.length < 5) return;

    const box = buildSearchBox("Digite o nome do serviço ou valor...", (value) => {
      const term = normalize(value);
      options.forEach((opt) => {
        const text = normalize(opt.textContent || "");
        opt.style.display = !term || text.includes(term) ? "" : "none";
      });
    });
    box.setAttribute(MARK, "select");
    listbox.parentElement?.insertBefore(box, listbox);
    const input = box.querySelector("input");
    window.setTimeout(() => input?.focus(), 0);
  });
}

function cleanup() {
  document.querySelectorAll(`[${MARK}]`).forEach((el) => el.remove());
}

export function ContractFormEnhancer() {
  const location = useLocation();
  const active = location.pathname.startsWith("/cliente/contratos");

  useEffect(() => {
    if (!active) {
      cleanup();
      return;
    }

    let scheduled = false;
    const run = () => {
      scheduled = false;
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
      if (dialog) enhanceCustomers(dialog);
      enhanceSelects();
    };
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(run);
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();

    return () => {
      observer.disconnect();
      cleanup();
    };
  }, [active]);

  return null;
}

export default ContractFormEnhancer;
