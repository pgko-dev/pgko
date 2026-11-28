import { useToggle } from "@mantine/hooks";
import { EyeIcon, EyeOffIcon, SquareAsterisk, SquareCheck } from "lucide-react";
import type React from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { InputField } from "./input-field.tsx";
import styles from "./password-field.module.css";

export function PasswordField({
  confirmPassword,
  className,
  ...rest
}: { confirmPassword?: boolean } & Readonly<
  Omit<React.ComponentProps<typeof InputField>, "inlineStart" | "inlineEnd" | "type">
>) {
  const { t } = useTranslation();
  const [showPassword, toggleShowPassword] = useToggle([false, true]);

  return (
    <InputField
      {...rest}
      className={cn(className, styles["hide-password-toggle"])}
      type={showPassword ? "text" : "password"}
      inlineStart={confirmPassword ? <SquareCheck /> : <SquareAsterisk />}
      inlineEnd={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 text-muted-foreground"
          aria-label={t(
            confirmPassword
              ? "ui.field.action.showConfirmPassword"
              : "ui.field.action.showPassword",
          )}
          aria-pressed={showPassword}
          onClick={() => toggleShowPassword()}
        >
          {showPassword ? <EyeIcon aria-hidden="true" /> : <EyeOffIcon aria-hidden="true" />}
        </Button>
      }
    />
  );
}
