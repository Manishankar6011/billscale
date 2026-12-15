import React from "react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/utils";

interface NewSaleButtonProps {
  onClick: () => void;
  compact?: boolean;
  className?: string;
}

/**
 * Primary pill-style CTA button to start a new sale.
 */
const NewSaleButton: React.FC<NewSaleButtonProps> = ({
  onClick,
  compact = false,
  className,
}) => {
  const { t } = useTranslation();

  return (
    <div className={cn("relative shrink-0", className)}>
      <span className="pointer-events-none absolute -inset-1 rounded-full bg-accent-500/30 animate-pulse opacity-75" />
      <button
        type="button"
        onClick={onClick}
        title="Create New Sale (Alt + S)"
        className={cn(
          "group relative flex items-center rounded-full bg-gradient-to-r from-accent-600 to-accent-500 hover:from-accent-700 hover:to-accent-600 text-white font-black uppercase tracking-wider shadow-[0_14px_32px_-4px_rgba(234,88,12,0.7)] hover:shadow-[0_18px_40px_-4px_rgba(234,88,12,0.85)] hover:-translate-y-0.5 transition-all duration-300 active:scale-95 border border-white/25",
          compact
            ? "gap-1.5 pl-2 pr-3 py-1.5 text-[10px]"
            : "gap-2 pl-3 pr-4 py-2.5 text-[11px]",
        )}
      >
        <span
          className={cn(
            "rounded-full bg-white/20 flex items-center justify-center shrink-0",
            compact ? "w-5 h-5" : "w-6 h-6",
          )}
        >
          <Plus
            size={compact ? 12 : 14}
            className="group-hover:rotate-90 transition-transform duration-300"
          />
        </span>
        <span>{t("billing.new_sale") || "New Sale"}</span>
      </button>
    </div>
  );
};

export default NewSaleButton;
