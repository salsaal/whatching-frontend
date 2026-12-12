"use client";

import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { Loader2, MailX, UsersRound } from "lucide-react";
import { toast } from "sonner";

import {
  acceptInvite,
  acceptInviteAsNewUser,
  getInvite
} from "@/client-api/functions/auth";
import { getMyOrganizations } from "@/client-api/functions/organizations";
import type { InvitePreview } from "@/client-api/types/auth.type";
import {
  AuthAlt,
  AuthField,
  AuthFormError,
  AuthHeader,
  AuthInput,
  AuthSubmit,
  authInputClass,
  authLinkClass,
  enter,
  PasswordInput
} from "@/components/auth/AuthUI";
import { Button } from "@/components/ui/button";
import PhoneNumberInput, {
  buildInternationalPhoneNumber
} from "@/components/ui/phone-number-input";
import { useLogout } from "@/hooks/useLogout";
import AuthLayout from "@/layouts/AuthLayout";
import { formatDate } from "@/lib/displayFormat";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useOrganizationStore } from "@/stores/organizationStore";

// The link from a team invite email: /invite/<token>. A new person makes
// their account here and joins; someone with an account signs in, comes
// back here and presses Join. Nobody joins without accepting.

const newAccountSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your name"),
    phone: z.string().min(6, "Enter your phone number"),
    password: z.string().min(8, "At least 8 characters"),
    confirmPassword: z.string()
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"]
  });

type NewAccountForm = z.infer<typeof newAccountSchema>;

const errorMessage = (error: unknown, fallback: string) =>
  (error as AxiosError<{ message?: string }>)?.response?.data?.message ||
  fallback;

const sameEmail = (a?: string | null, b?: string | null) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

/** Selects the workspace just joined and opens Conversations. */
function useOpenJoinedWorkspace() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const setOrganizations = useOrganizationStore(
    (state) => state.setOrganizations
  );
  const setActiveOrganization = useOrganizationStore(
    (state) => state.setActiveOrganization
  );

  return async (orgId: string) => {
    try {
      const response = await getMyOrganizations();
      const organizations = response.data.organizations;
      setOrganizations(organizations);
      const joined = organizations.find((item) => item._id === orgId);
      if (joined) {
        setActiveOrganization(joined);
        void queryClient.invalidateQueries({ queryKey: ["membership"] });
        void queryClient.invalidateQueries({ queryKey: ["organizations"] });
        await router.replace("/conversations");
        return;
      }
    } catch {
      // Falls through to the list, where the new workspace shows up.
    }
    await router.replace("/workspaces");
  };
}

function NewAccountForm({
  token,
  invite,
  onJoining
}: {
  token: string;
  invite: InvitePreview;
  /** Signing in swaps this page's view; the page shows "Opening…". */
  onJoining: () => void;
}) {
  const queryClient = useQueryClient();
  const setAuth = useAuthStore((state) => state.setAuth);
  const openWorkspace = useOpenJoinedWorkspace();
  const [formError, setFormError] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const shake = () => setShakeKey((current) => current + 1);
  const [countryCode, setCountryCode] = useState("+91");
  const [countryIso, setCountryIso] = useState("IN");
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors }
  } = useForm<NewAccountForm>({ resolver: zodResolver(newAccountSchema) });
  const watchedPhone = watch("phone") || "";

  const { mutate, isPending } = useMutation({
    mutationFn: acceptInviteAsNewUser,
    meta: { showToast: false },
    onSuccess: async (response) => {
      onJoining();
      queryClient.clear();
      setAuth({ token: response.token, user: response.data.user });
      toast.success(`Welcome to ${response.data.workspaceName}.`);
      await openWorkspace(response.data.orgId);
    },
    onError: (error) => {
      setFormError(
        errorMessage(error, "We couldn't make your account. Try again.")
      );
      shake();
    }
  });

  const onSubmit = (data: NewAccountForm) => {
    setFormError("");
    mutate({
      token,
      name: data.name.trim(),
      phoneNumber: buildInternationalPhoneNumber(countryCode, data.phone),
      countryIso,
      password: data.password,
      passwordConfirm: data.confirmPassword
    });
  };
  const phoneMotion = enter(0.26);

  return (
    <AuthLayout shakeKey={shakeKey}>
      <AuthHeader
        title={`Join ${invite.workspaceName}`}
        subtitle={
          invite.inviterName
            ? `${invite.inviterName} invited you. Set up your account to join.`
            : "Set up your account to join."
        }
      />
      <form
        onSubmit={handleSubmit(onSubmit, shake)}
        className="mt-6 grid gap-4"
        noValidate
      >
        <AuthField label="Email" htmlFor="invite-email" delay={0.14}>
          <AuthInput
            id="invite-email"
            type="email"
            value={invite.email}
            readOnly
            className="bg-muted/50 text-muted-foreground"
          />
        </AuthField>
        <AuthField
          label="Your name"
          htmlFor="invite-name"
          error={errors.name?.message}
          delay={0.2}
        >
          <AuthInput
            id="invite-name"
            autoComplete="name"
            placeholder="Aisha Khan"
            aria-invalid={Boolean(errors.name)}
            {...register("name")}
          />
        </AuthField>
        <div
          className={cn("grid gap-[7px]", phoneMotion.className)}
          style={phoneMotion.style}
        >
          <label htmlFor="invite-phone" className="text-[13.5px] font-semibold">
            Phone
          </label>
          <PhoneNumberInput
            id="invite-phone"
            inputClassName={authInputClass}
            selectClassName={cn(authInputClass, "px-2")}
            countryCode={countryCode}
            countryIso={countryIso}
            phoneNumber={watchedPhone}
            placeholder="9876543210"
            onCountryCodeChange={setCountryCode}
            onCountryIsoChange={setCountryIso}
            onPhoneNumberChange={(value) =>
              setValue("phone", value, { shouldValidate: true })
            }
          />
          <input type="hidden" {...register("phone")} />
          {errors.phone && (
            <p className="text-xs text-destructive">{errors.phone.message}</p>
          )}
        </div>
        <AuthField
          label="Password"
          htmlFor="invite-password"
          error={errors.password?.message}
          delay={0.3}
        >
          <PasswordInput
            id="invite-password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            aria-invalid={Boolean(errors.password)}
            {...register("password")}
          />
        </AuthField>
        <AuthField
          label="Confirm password"
          htmlFor="invite-confirm-password"
          error={errors.confirmPassword?.message}
          delay={0.34}
        >
          <PasswordInput
            id="invite-confirm-password"
            autoComplete="new-password"
            placeholder="Type it again"
            aria-invalid={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
        </AuthField>
        <AuthFormError message={formError} />
        <AuthSubmit isLoading={isPending}>
          Join {invite.workspaceName}
        </AuthSubmit>
      </form>
      <AuthAlt>
        Already have an account?{" "}
        <Link
          href={{
            pathname: "/auth/login",
            query: { next: `/invite/${token}` }
          }}
          className={authLinkClass}
        >
          Log in
        </Link>
      </AuthAlt>
    </AuthLayout>
  );
}

function JoinCard({
  token,
  invite,
  onJoining
}: {
  token: string;
  invite: InvitePreview;
  onJoining: () => void;
}) {
  const openWorkspace = useOpenJoinedWorkspace();
  const user = useAuthStore((state) => state.user);
  const { logout, isLoggingOut } = useLogout();
  const [wrongAccount, setWrongAccount] = useState("");

  const { mutate, isPending } = useMutation({
    mutationFn: () => acceptInvite(token),
    meta: { showToast: false },
    onSuccess: async (response) => {
      onJoining();
      toast.success(response.message || `You joined ${invite.workspaceName}.`);
      await openWorkspace(response.data.orgId);
    },
    onError: (error) => {
      const message = errorMessage(
        error,
        "We couldn't add you to the team. Try again."
      );
      if ((error as AxiosError)?.response?.status === 403) {
        setWrongAccount(message);
        return;
      }
      toast.error(message);
    }
  });

  const isOtherAccount =
    Boolean(wrongAccount) || !sameEmail(user?.email, invite.email);

  return (
    <AuthLayout>
      <div className="text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent text-primary">
          <UsersRound className="size-6" />
        </span>
        <div className="mt-4">
          <AuthHeader
            title={`Join ${invite.workspaceName}`}
            subtitle={
              <span className="mx-auto">
                {invite.inviterName
                  ? `${invite.inviterName} invited ${invite.email}.`
                  : `This invite is for ${invite.email}.`}
              </span>
            }
          />
        </div>
      </div>
      {isOtherAccount ? (
        <div className="mt-6 space-y-4 text-sm">
          <p className="rounded-lg bg-muted/60 p-3 text-muted-foreground">
            {wrongAccount ||
              `You're signed in as ${user?.email}. This invite was sent to ${invite.email}. Sign in with that email to accept it.`}
          </p>
          <Button
            type="button"
            className="h-12 w-full text-[15px] font-semibold"
            isLoading={isLoggingOut}
            onClick={() => void logout(`/invite/${token}`)}
          >
            Sign out and switch account
          </Button>
        </div>
      ) : (
        <div className="mt-6">
          <Button
            type="button"
            className="h-12 w-full text-[15px] font-semibold"
            isLoading={isPending}
            onClick={() => mutate()}
          >
            Join {invite.workspaceName}
          </Button>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            The link works until {formatDate(invite.expiresAt)}.
          </p>
        </div>
      )}
    </AuthLayout>
  );
}

function SignInToJoin({
  token,
  invite
}: {
  token: string;
  invite: InvitePreview;
}) {
  const router = useRouter();
  return (
    <AuthLayout>
      <AuthHeader
        title={`Join ${invite.workspaceName}`}
        subtitle={
          invite.inviterName
            ? `${invite.inviterName} invited ${invite.email}.`
            : `This invite is for ${invite.email}.`
        }
      />
      <p className="mt-4 text-sm text-muted-foreground">
        You already have a Whatching account. Log in with {invite.email}, then
        press Join.
      </p>
      <Button
        type="button"
        className="mt-6 h-12 w-full text-[15px] font-semibold"
        onClick={() =>
          router.push({
            pathname: "/auth/login",
            query: { next: `/invite/${token}` }
          })
        }
      >
        Log in to join
      </Button>
    </AuthLayout>
  );
}

export default function InvitePage() {
  const router = useRouter();
  const token =
    typeof router.query.token === "string" ? router.query.token : "";
  const isSignedIn = useAuthStore(
    (state) => state.isAuthenticated && Boolean(state.token)
  );

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["invite", token],
    queryFn: () => getInvite(token),
    enabled: Boolean(token),
    retry: false,
    refetchOnWindowFocus: false
  });
  const invite = data?.data.invite;
  const [joiningName, setJoiningName] = useState("");

  if (joiningName) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center gap-3 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-7 animate-spin text-primary" />
          Opening {joiningName}…
        </div>
      </AuthLayout>
    );
  }

  if (!router.isReady || isLoading || (!invite && !isError)) {
    return (
      <AuthLayout>
        <div className="flex justify-center py-10">
          <Loader2 className="size-7 animate-spin text-primary" />
        </div>
      </AuthLayout>
    );
  }

  if (isError || !invite) {
    return (
      <AuthLayout>
        <div className="text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <MailX className="size-6" />
          </span>
          <div className="mt-4">
            <AuthHeader
              title="This invite can't be used"
              subtitle={
                <span className="mx-auto">
                  {errorMessage(
                    error,
                    "We couldn't open this invite. Check the link and try again."
                  )}
                </span>
              }
            />
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Ask the workspace owner to send you a new invite.
          </p>
        </div>
        <AuthAlt>
          <Link href="/auth/login" className={authLinkClass}>
            Go to login
          </Link>
        </AuthAlt>
      </AuthLayout>
    );
  }

  const onJoining = () => setJoiningName(invite.workspaceName);
  if (isSignedIn) {
    return <JoinCard token={token} invite={invite} onJoining={onJoining} />;
  }
  if (invite.hasAccount) return <SignInToJoin token={token} invite={invite} />;
  return <NewAccountForm token={token} invite={invite} onJoining={onJoining} />;
}
