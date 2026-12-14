import { useEffect, useRef, useState } from "react";
import { ArrowRight, ShoppingBag, X } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Alert } from "@/components/feedback/alert";
import { useToast } from "@/components/feedback/toast";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { ApiError } from "@/services/api/client";
import { useAuth } from "@/services/auth/auth-provider";

export type CustomerAuthMode = "login" | "register";

type Props = {
  mode: CustomerAuthMode;
  shopName: string;
  logoUrl?: string;
  onClose: () => void;
  onModeChange: (mode: CustomerAuthMode) => void;
  onSuccess: () => void;
};

const schema = z.object({
  displayName: z.string().trim().max(120),
  email: z.string().trim().email("Enter a valid email address").max(254),
  password: z.string().min(12, "Use at least 12 characters").max(128),
  confirmPassword: z.string(),
});

type Values = z.infer<typeof schema>;

export function CustomerAuthModal({
  mode,
  shopName,
  logoUrl,
  onClose,
  onModeChange,
  onSuccess,
}: Props) {
  const { login, registerCustomer } = useAuth();
  const { notify } = useToast();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const busyRef = useRef(false);
  const [serverError, setServerError] = useState("");

  const isRegister = mode === "register";

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const busy = form.formState.isSubmitting;

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    dialog?.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;

      if (previousFocus instanceof HTMLElement) {
        previousFocus.focus();
      }
    };
  }, []);

  function close() {
    if (!busyRef.current) {
      onClose();
    }
  }

  function switchMode(nextMode: CustomerAuthMode) {
    if (busyRef.current) return;

    setServerError("");
    form.clearErrors();
    form.reset({
      displayName: "",
      email: form.getValues("email"),
      password: "",
      confirmPassword: "",
    });

    onModeChange(nextMode);
  }

  async function submit(values: Values) {
    if (busyRef.current) return;

    setServerError("");

    if (isRegister) {
      if (!values.displayName.trim()) {
        form.setError("displayName", {
          message: "Enter your full name",
        });
        return;
      }

      if (values.password !== values.confirmPassword) {
        form.setError("confirmPassword", {
          message: "Passwords do not match",
        });
        return;
      }
    }

    busyRef.current = true;

    try {
      if (isRegister) {
        await registerCustomer({
          displayName: values.displayName,
          email: values.email,
          password: values.password,
        });

        notify("Account created successfully");
      } else {
        await login("customer", {
          email: values.email,
          password: values.password,
        });

        notify("Signed in successfully");
      }

      onSuccess();
    } catch (error) {
      if (error instanceof ApiError) {
        const fields = error.fieldMessages();

        for (const field of [
          "displayName",
          "email",
          "password",
        ] as const) {
          if (fields[field]) {
            form.setError(field, {
              message: fields[field],
            });
          }
        }

        setServerError(error.message);
      } else {
        setServerError(
          "Something went wrong. Please try again."
        );
      }
    } finally {
      busyRef.current = false;
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="customer-auth-dialog"
      aria-labelledby="customer-auth-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          close();
        }
      }}
    >
      <div className="customer-auth-panel">
        <button
          type="button"
          className="customer-auth-close"
          aria-label="Close authentication"
          disabled={busy}
          onClick={close}
        >
          <X className="size-5" />
        </button>

        <div className="customer-auth-brand">
          {logoUrl ? (
            <img src={logoUrl} alt={`${shopName} logo`} />
          ) : (
            <ShoppingBag className="size-9" />
          )}

          <p>{shopName}</p>
        </div>

        <h2 id="customer-auth-title">
          {isRegister ? "Create your account" : "Welcome back!"}
        </h2>

        <p className="customer-auth-description">
          {isRegister
            ? "Create an account and start shopping."
            : "Sign in to continue shopping."}
        </p>

        <div className="customer-auth-tabs">
          <button
            type="button"
            disabled={busy}
            aria-pressed={!isRegister}
            className={!isRegister ? "is-active" : ""}
            onClick={() => switchMode("login")}
          >
            Login
          </button>

          <button
            type="button"
            disabled={busy}
            aria-pressed={isRegister}
            className={isRegister ? "is-active" : ""}
            onClick={() => switchMode("register")}
          >
            Sign up
          </button>
        </div>

        {serverError && (
          <div className="mb-4">
            <Alert tone="error">{serverError}</Alert>
          </div>
        )}

        <form
          className="space-y-4"
          onSubmit={(event) =>
            void form.handleSubmit(submit)(event)
          }
          noValidate
        >
          {isRegister && (
            <FormField
              id="customer-modal-name"
              label="Full name"
              error={form.formState.errors.displayName?.message}
            >
              <Input
                id="customer-modal-name"
                autoComplete="name"
                placeholder="Enter your full name"
                {...form.register("displayName")}
              />
            </FormField>
          )}

          <FormField
            id="customer-modal-email"
            label="Email address"
            error={form.formState.errors.email?.message}
          >
            <Input
              id="customer-modal-email"
              type="email"
              autoComplete="email"
              placeholder="Enter your email"
              {...form.register("email")}
            />
          </FormField>

          <FormField
            id="customer-modal-password"
            label="Password"
            hint={isRegister ? "Use 12–128 characters." : undefined}
            error={form.formState.errors.password?.message}
          >
            <PasswordInput
              id="customer-modal-password"
              autoComplete={
                isRegister ? "new-password" : "current-password"
              }
              placeholder="Enter your password"
              {...form.register("password")}
            />
          </FormField>

          {isRegister && (
            <FormField
              id="customer-modal-confirm-password"
              label="Confirm password"
              error={form.formState.errors.confirmPassword?.message}
            >
              <PasswordInput
                id="customer-modal-confirm-password"
                autoComplete="new-password"
                placeholder="Confirm your password"
                {...form.register("confirmPassword")}
              />
            </FormField>
          )}

          <Button
            type="submit"
            loading={busy}
            disabled={busy}
            className="customer-auth-submit w-full"
          >
            {isRegister ? "Create account" : "Sign in"}
            <ArrowRight className="size-4" />
          </Button>
        </form>

        <p className="customer-auth-switch">
          {isRegister ? "Already registered?" : "New customer?"}

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              switchMode(isRegister ? "login" : "register")
            }
          >
            {isRegister ? "Login" : "Create account"}
          </button>
        </p>
      </div>
    </dialog>
  );
}