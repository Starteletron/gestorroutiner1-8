import {
  ShoppingCart, Briefcase, Receipt, Users, Building, Car, Zap, Wifi, Phone,
  CreditCard, Banknote, Wallet, PiggyBank, Gift, Package, Truck, Coffee,
  Utensils, Home, Wrench, Shield, Heart, GraduationCap, Plane, Calendar,
  FileText, Tag, TrendingUp, TrendingDown,
} from "lucide-react";

export const CATEGORY_ICONS = [
  { name: "ShoppingCart", component: ShoppingCart },
  { name: "Briefcase", component: Briefcase },
  { name: "Receipt", component: Receipt },
  { name: "Users", component: Users },
  { name: "Building", component: Building },
  { name: "Car", component: Car },
  { name: "Zap", component: Zap },
  { name: "Wifi", component: Wifi },
  { name: "Phone", component: Phone },
  { name: "CreditCard", component: CreditCard },
  { name: "Banknote", component: Banknote },
  { name: "Wallet", component: Wallet },
  { name: "PiggyBank", component: PiggyBank },
  { name: "Gift", component: Gift },
  { name: "Package", component: Package },
  { name: "Truck", component: Truck },
  { name: "Coffee", component: Coffee },
  { name: "Utensils", component: Utensils },
  { name: "Home", component: Home },
  { name: "Wrench", component: Wrench },
  { name: "Shield", component: Shield },
  { name: "Heart", component: Heart },
  { name: "GraduationCap", component: GraduationCap },
  { name: "Plane", component: Plane },
  { name: "Calendar", component: Calendar },
  { name: "FileText", component: FileText },
  { name: "TrendingUp", component: TrendingUp },
  { name: "TrendingDown", component: TrendingDown },
  { name: "Tag", component: Tag },
] as const;

export const CATEGORY_COLORS = [
  { name: "green", class: "bg-green-500" },
  { name: "red", class: "bg-red-500" },
  { name: "blue", class: "bg-blue-500" },
  { name: "yellow", class: "bg-yellow-500" },
  { name: "purple", class: "bg-purple-500" },
  { name: "orange", class: "bg-orange-500" },
  { name: "pink", class: "bg-pink-500" },
  { name: "cyan", class: "bg-cyan-500" },
  { name: "gray", class: "bg-gray-500" },
] as const;

export const getIconComponent = (iconName: string | null) => {
  if (!iconName) return Tag;
  return CATEGORY_ICONS.find((i) => i.name === iconName)?.component || Tag;
};

export const getColorClass = (colorName: string | null) => {
  if (!colorName) return "bg-gray-500";
  return CATEGORY_COLORS.find((c) => c.name === colorName)?.class || "bg-gray-500";
};
