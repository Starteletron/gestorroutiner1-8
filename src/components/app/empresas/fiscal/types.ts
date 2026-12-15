export interface RuleTarget {
  kind: "ncm" | "general" | "product";
  ncm?: string | null;
  productId?: string | null;
  label: string;
}

export interface RuleParams {
  columns?: Record<string, Record<string, any>>;
  common?: Record<string, any>;
  sections?: Record<string, Record<string, any>>;
}
