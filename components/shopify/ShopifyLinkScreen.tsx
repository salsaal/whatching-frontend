import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { forgotPassword } from "@/client-api/functions/auth";
import { linkShopify, signupShopify } from "@/client-api/functions/shopify";
import type {
  ShopifySessionResponse,
  ShopifyShopInfo,
  ShopifyWorkspaceChoice
} from "@/client-api/types/shopify.type";
import { SHOPIFY_SESSION_KEY } from "@/components/shopify/shopifyStoreApi";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PhoneNumberInput, {
  buildInternationalPhoneNumber
} from "@/components/ui/phone-number-input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { phoneCountryFor } from "@/lib/phoneCountry";
import { WHATCHING_PRIVACY_URL, WHATCHING_TERMS_URL } from "@/lib/shopify";
import { storeErrorMessage } from "@/lib/store";

const OPT_IN_TEXT =
  "My store's checkout tells customers they'll get order updates on WhatsApp.";

function OptInBox({
  checked,
  onChange
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2 text-sm">
        <Checkbox
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
          className="mt-0.5"
        />
        {OPT_IN_TEXT}
      </label>
      <p className="mt-1 ml-6 text-xs text-muted-foreground">
        For example, a line near the checkout button: &ldquo;We&apos;ll send
        your order updates on WhatsApp.&rdquo;
      </p>
    </div>
  );
}

/** A password field with a show/hide button. */
function PasswordField({
  id,
  value,
  onChange,
  autoComplete
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={isVisible ? "text" : "password"}
        autoComplete={autoComplete}
        className="pr-10"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
      <button
        type="button"
        onClick={() => setIsVisible((current) => !current)}
        aria-label={isVisible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
      >
        {isVisible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

const HOW_IT_WORKS = [
  "Connect your WhatsApp number",
  "Turn on order messages",
  "Buyers get their order updates on WhatsApp"
];

/**
 * The first screen for a store that isn't linked yet: sign in to an
 * existing Whatching account, or create one here ("I'm new"). Nothing on
 * it leads to the Whatching website, so no Razorpay checkout either.
 */
export function ShopifyLinkScreen({
  shop,
  prefill
}: {
  shop: ShopifyShopInfo;
  /** The shop owner's email and name from Shopify; editable. */
  prefill?: { email: string | null; name: string | null } | null;
}) {
  // Most merchants who install from the App Store are new to Whatching.
  const [mode, setMode] = useState("new");
  const [email, setEmail] = useState(prefill?.email || "");

  return (
    <section className="mx-auto max-w-md rounded-lg border bg-white p-6 shadow-xs sm:p-8">
      <h1 className="font-heading text-2xl font-semibold">
        Connect your Whatching account
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Connect {shop.name} to your Whatching account to send order updates on
        WhatsApp.
      </p>
      <ol className="mt-4 grid gap-2 rounded-md bg-muted/50 p-3 text-sm sm:grid-cols-3">
        {HOW_IT_WORKS.map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {index + 1}
            </span>
            <span className="text-muted-foreground">{step}</span>
          </li>
        ))}
      </ol>

      <Tabs value={mode} onValueChange={setMode} className="mt-6 gap-5">
        <TabsList className="grid h-auto w-full grid-cols-2">
          <TabsTrigger value="existing" className="whitespace-normal">
            I already use Whatching
          </TabsTrigger>
          <TabsTrigger value="new" className="whitespace-normal">
            I&apos;m new to Whatching
          </TabsTrigger>
        </TabsList>
        <TabsContent value="existing">
          <ShopifySignInForm email={email} onEmailChange={setEmail} />
        </TabsContent>
        <TabsContent value="new">
          <ShopifySignupForm
            shop={shop}
            prefill={prefill}
            onExistingAccount={(existingEmail) => {
              setEmail(existingEmail);
              setMode("existing");
            }}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}

/**
 * Link this Shopify store to a Whatching workspace, with the merchant's
 * Whatching email and password. Someone in several workspaces picks one;
 * the password is kept in memory for that step only.
 */
function ShopifySignInForm({
  email,
  onEmailChange
}: {
  email: string;
  onEmailChange: (email: string) => void;
}) {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [workspaces, setWorkspaces] = useState<ShopifyWorkspaceChoice[] | null>(
    null
  );
  const [workspaceId, setWorkspaceId] = useState("");
  // The chosen workspace already has another Shopify store: ask first.
  const [storeSwitch, setStoreSwitch] = useState<{
    workspace: ShopifyWorkspaceChoice;
    currentStore: { name: string; billedThere: boolean };
  } | null>(null);
  const [error, setError] = useState("");
  const [isForgotOpen, setIsForgotOpen] = useState(false);

  const { mutate, isPending } = useMutation({
    mutationFn: linkShopify,
    meta: { showToast: false },
    onSuccess: (response) => {
      const data = response.data;
      if (data.needsWorkspace) {
        setWorkspaces(data.workspaces);
        setWorkspaceId("");
        return;
      }
      if (data.needsStoreSwitch) {
        setStoreSwitch({
          workspace: data.workspace,
          currentStore: data.currentStore
        });
        return;
      }
      setStoreSwitch(null);
      setPassword("");
      queryClient.setQueryData<ShopifySessionResponse>(SHOPIFY_SESSION_KEY, {
        status: response.status,
        data: { shop: data.shop, link: data.link }
      });
      if (data.link) toast.success("Your Whatching account is connected.");
    },
    onError: (linkError) =>
      setError(
        storeErrorMessage(
          linkError,
          "We couldn't connect your account. Please try again."
        )
      )
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    mutate({
      email: email.trim(),
      password,
      optInConfirmed: true,
      ...(workspaces && workspaceId ? { workspaceId } : {})
    });
  };

  const switchStore = () => {
    if (!storeSwitch) return;
    setError("");
    mutate({
      email: email.trim(),
      password,
      optInConfirmed: true,
      workspaceId: storeSwitch.workspace.id,
      replaceStore: true
    });
  };

  const startOver = () => {
    setStoreSwitch(null);
    setWorkspaces(null);
    setWorkspaceId("");
    setPassword("");
    setError("");
  };

  if (isForgotOpen) {
    return (
      <ShopifyForgotPassword
        email={email}
        onEmailChange={onEmailChange}
        onBack={() => setIsForgotOpen(false)}
      />
    );
  }

  if (storeSwitch) {
    const { workspace, currentStore } = storeSwitch;
    const workspaceName = workspace.name || "This workspace";
    return (
      <div className="space-y-4">
        <div className="rounded-lg border bg-muted/40 p-4">
          <h2 className="font-heading text-base font-semibold">
            Connect this store instead?
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {workspaceName} is connected to {currentStore.name}. If you
            continue, {currentStore.name} stops getting order updates and this
            store is connected instead.
          </p>
          {currentStore.billedThere && (
            <p className="mt-2 text-sm text-muted-foreground">
              Your Whatching plan on {currentStore.name}&apos;s Shopify bill is
              cancelled. You&apos;ll choose a plan for this store next.
            </p>
          )}
        </div>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            type="button"
            className="sm:flex-1"
            disabled={isPending}
            onClick={switchStore}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Connect this store
          </Button>
          <Button
            type="button"
            variant="outline"
            className="sm:flex-1"
            disabled={isPending}
            onClick={() => {
              setStoreSwitch(null);
              setError("");
            }}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Only the account&apos;s owner or an admin can connect.
      </p>
      {workspaces ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">
            Which workspace should this store use?
          </p>
          <RadioGroup
            value={workspaceId}
            onValueChange={setWorkspaceId}
            aria-label="Workspace"
          >
            {workspaces.map((workspace) => (
              <Label
                key={workspace.id}
                htmlFor={`workspace-${workspace.id}`}
                className="flex cursor-pointer items-center gap-3 rounded-md border p-3 font-normal has-[[data-state=checked]]:border-primary"
              >
                <RadioGroupItem
                  id={`workspace-${workspace.id}`}
                  value={workspace.id}
                />
                {workspace.name || "Unnamed workspace"}
              </Label>
            ))}
          </RadioGroup>
          <button
            type="button"
            onClick={startOver}
            className="cursor-pointer text-sm text-primary hover:underline"
          >
            Use a different account
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="shopify-link-email">Email</Label>
            <Input
              id="shopify-link-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => onEmailChange(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="shopify-link-password">Password</Label>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setIsForgotOpen(true);
                }}
                className="cursor-pointer text-sm text-primary hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <PasswordField
              id="shopify-link-password"
              autoComplete="current-password"
              value={password}
              onChange={setPassword}
            />
          </div>
          <OptInBox checked={optIn} onChange={setOptIn} />
        </>
      )}

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button
        type="submit"
        className="w-full"
        disabled={
          isPending ||
          !email.trim() ||
          !password ||
          !optIn ||
          Boolean(workspaces && !workspaceId)
        }
      >
        {isPending && <Loader2 className="size-4 animate-spin" />}
        Connect
      </Button>
    </form>
  );
}

/**
 * "Forgot password?" without leaving Shopify admin: the email gets a link
 * to set a new password, then the merchant signs in here.
 */
function ShopifyForgotPassword({
  email,
  onEmailChange,
  onBack
}: {
  email: string;
  onEmailChange: (email: string) => void;
  onBack: () => void;
}) {
  const [error, setError] = useState("");
  const { mutate, isPending, isSuccess } = useMutation({
    mutationFn: forgotPassword,
    meta: { showToast: false },
    onError: (requestError) =>
      setError(
        storeErrorMessage(
          requestError,
          "We couldn't send the link just now. Please try again."
        )
      )
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim()) return;
    setError("");
    mutate({ email: email.trim(), from: "shopify" });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="font-heading text-base font-semibold">
          Set a new password
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          We&apos;ll email you a link to set a new password.
        </p>
      </div>
      {isSuccess ? (
        <p className="rounded-md bg-muted/60 p-3 text-sm" role="status">
          If that email has a Whatching account, we&apos;ve sent a link to set a
          new password. Set it, then sign in here.
        </p>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="shopify-forgot-email">Email</Label>
            <Input
              id="shopify-forgot-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => onEmailChange(event.target.value)}
              required
            />
          </div>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button
            type="submit"
            className="w-full"
            disabled={isPending || !email.trim()}
          >
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Send link
          </Button>
        </>
      )}
      <button
        type="button"
        onClick={onBack}
        className="cursor-pointer text-sm text-primary hover:underline"
      >
        Back to sign in
      </button>
    </form>
  );
}

const isExistingAccountError = (error: unknown) => {
  const response = (error as AxiosError<{ message?: string }>)?.response;
  return (
    response?.status === 409 &&
    /account with this email already exists/i.test(response.data?.message || "")
  );
};

/**
 * "I'm new to Whatching": creates the account, the workspace (Shopify
 * bills it) and the link in one step. The billing screen comes next.
 */
function ShopifySignupForm({
  shop,
  prefill,
  onExistingAccount
}: {
  shop: ShopifyShopInfo;
  prefill?: { email: string | null; name: string | null } | null;
  onExistingAccount: (email: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(prefill?.name || "");
  const [email, setEmail] = useState(prefill?.email || "");
  // The store's own country first; India when Shopify doesn't say.
  const startCountry = phoneCountryFor(shop.country);
  const [countryCode, setCountryCode] = useState(
    startCountry?.countryCode || "+91"
  );
  const [countryIso, setCountryIso] = useState<string>(
    startCountry?.countryIso || "IN"
  );
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState(shop.name || "");
  const [password, setPassword] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [error, setError] = useState("");

  const { mutate, isPending } = useMutation({
    mutationFn: signupShopify,
    meta: { showToast: false },
    onSuccess: (response) => {
      setPassword("");
      toast.success(
        response.message ||
          "Your Whatching account is ready. We've emailed you a link to confirm your address."
      );
      queryClient.setQueryData<ShopifySessionResponse>(SHOPIFY_SESSION_KEY, {
        status: response.status,
        data: response.data
      });
    },
    onError: (signupError) => {
      if (isExistingAccountError(signupError)) {
        onExistingAccount(email.trim());
        toast.info("You already have a Whatching account. Sign in here.");
        return;
      }
      setError(
        storeErrorMessage(
          signupError,
          "We couldn't create your account. Please try again."
        )
      );
    }
  });

  const canSubmit =
    !isPending &&
    name.trim().length >= 2 &&
    Boolean(email.trim()) &&
    phone.trim().length >= 6 &&
    businessName.trim().length >= 2 &&
    password.length >= 8 &&
    optIn;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;
    setError("");
    mutate({
      name: name.trim(),
      email: email.trim(),
      phoneNumber: buildInternationalPhoneNumber(countryCode, phone),
      countryIso,
      password,
      businessName: businessName.trim(),
      optInConfirmed: true
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        You&apos;ll need a phone number for WhatsApp Business.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="shopify-signup-name">Your name</Label>
        <Input
          id="shopify-signup-name"
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="shopify-signup-email">Email</Label>
        <Input
          id="shopify-signup-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="shopify-signup-phone">Phone</Label>
        <PhoneNumberInput
          id="shopify-signup-phone"
          countryCode={countryCode}
          countryIso={countryIso}
          phoneNumber={phone}
          placeholder="9876543210"
          onCountryCodeChange={setCountryCode}
          onCountryIsoChange={setCountryIso}
          onPhoneNumberChange={setPhone}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="shopify-signup-business">Business name</Label>
        <Input
          id="shopify-signup-business"
          autoComplete="organization"
          value={businessName}
          onChange={(event) => setBusinessName(event.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="shopify-signup-password">Password</Label>
        <PasswordField
          id="shopify-signup-password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
        />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      <OptInBox checked={optIn} onChange={setOptIn} />

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={!canSubmit}>
        {isPending && <Loader2 className="size-4 animate-spin" />}
        Create account
      </Button>
      {/* New tabs: a plain link would take the Shopify admin frame away. */}
      <p className="text-center text-xs text-muted-foreground">
        By creating an account you agree to our{" "}
        <a
          href={WHATCHING_TERMS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline-offset-2 hover:underline"
        >
          Terms
        </a>{" "}
        and{" "}
        <a
          href={WHATCHING_PRIVACY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline-offset-2 hover:underline"
        >
          Privacy Policy
        </a>
        .
      </p>
    </form>
  );
}
