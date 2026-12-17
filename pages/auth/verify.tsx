"use client";

import { useEffect, useRef, useState } from "react";
import { ShieldCheck, Loader2, ArrowRight, RefreshCcw } from "lucide-react";
import { useRouter } from "next/router";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import AuthLayout from "@/layouts/AuthLayout";
import { Button } from "@/components/ui/button";
import { verifyEmail, resendVerification } from "@/client-api/functions/auth";
import { useAuthStore } from "@/stores/authStore";
import { AxiosError } from "axios";
import { authCarryQuery, isFromShopify, safeNextPath } from "@/lib/shopify";

/**
 * After confirming: where it was going (next), else for someone from the
 * Shopify app the WhatsApp connect step, else Overview. Through the
 * Workspaces page, which opens the only workspace (or the list).
 */
const afterVerifyPath = (
  query: Record<string, string | string[] | undefined>
) => {
  const next = safeNextPath(query.next);
  // A link that names its workspace picks it on the way in.
  if (next && new URLSearchParams(next.split("?")[1] || "").has("workspace")) {
    return next;
  }
  const target =
    next || (isFromShopify(query) ? "/overview?connectMeta=1" : null);
  return target
    ? `/workspaces?from=login&next=${encodeURIComponent(target)}`
    : "/workspaces?from=login";
};

export default function VerifyPage() {
  const router = useRouter();
  const token = Array.isArray(router.query.token)
    ? router.query.token[0]
    : router.query.token;
  const email = Array.isArray(router.query.email)
    ? router.query.email[0]
    : router.query.email;

  const fromShopify = isFromShopify(router.query);
  const carry = authCarryQuery(router.query);
  const loginLink = { pathname: "/auth/login", query: carry };
  const resendPayload = (address: string) =>
    fromShopify
      ? { email: address, from: "shopify" as const }
      : { email: address };

  const [status, setStatus] = useState<
    "loading" | "success" | "error" | "email_sent"
  >("loading");
  const queryClient = useQueryClient();
  const setAuth = useAuthStore((state) => state.setAuth);
  const verifiedTokenRef = useRef<string | null>(null);
  const missingTokenHandledRef = useRef(false);

  // 🔥 VERIFY MUTATION
  const { mutate: verifyMutate } = useMutation({
    mutationFn: verifyEmail,
    onSuccess: (data) => {
      const accessToken = data.token;

      if (accessToken) {
        setAuth({
          token: accessToken,
          user: data.data.user
        });
        queryClient.clear();
      }

      toast.success(data.message || "Email verified successfully");
      setStatus("success");
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(error?.response?.data?.message || "Verification failed");
      setStatus("error");
    }
  });

  // 🔥 RESEND MUTATION
  const { mutate: resendMutate, isPending: isResending } = useMutation({
    mutationFn: resendVerification,
    onSuccess: (data) => {
      toast.success(data.message || "Verification link sent");
    },
    onError: (error: AxiosError<{ message?: string }>) => {
      toast.error(error?.response?.data?.message || "Failed to resend");
    }
  });

  // 🔥 HANDLE VERIFY ON LOAD
  useEffect(() => {
    if (!router.isReady) return;

    // ❌ NO TOKEN → ERROR STATE
    if (!token) {
      if (missingTokenHandledRef.current) return;

      missingTokenHandledRef.current = true;
      if (email) {
        setStatus("email_sent");
        return;
      }
      setStatus("error");
      toast.error("Invalid or missing verification link");
      return;
    }

    if (verifiedTokenRef.current === token) return;

    verifiedTokenRef.current = token;
    verifyMutate(token);
  }, [email, router.isReady, token, verifyMutate]);

  return (
    <AuthLayout>
      <div className="text-center">
        {/* ICON */}
        <div className="mb-4 flex justify-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-accent">
            {status === "loading" ? (
              <Loader2 className="size-6 animate-spin text-primary" />
            ) : (
              <ShieldCheck className="size-6 text-primary" />
            )}
          </div>
        </div>

        {/* 🔄 LOADING */}
        {status === "loading" && (
          <>
            <h1 className="font-heading text-[28px] leading-tight font-extrabold tracking-[-0.5px]">
              Verifying your email...
            </h1>
            <p className="mt-1.5 text-[14.5px] text-muted-foreground">
              Please wait while we verify your account
            </p>
          </>
        )}

        {/* ✅ SUCCESS */}
        {status === "success" && (
          <>
            <h1 className="font-heading text-[28px] leading-tight font-extrabold tracking-[-0.5px]">
              Email verified 🎉
            </h1>
            <p className="mt-1.5 mb-6 text-[14.5px] text-muted-foreground">
              Your account is now active
            </p>

            <Button
              className="auth-submit h-12 w-full rounded-[var(--radius)] text-[15px]"
              onClick={() => router.push(afterVerifyPath(router.query))}
            >
              {fromShopify ? "Continue" : "Go to Overview"}
              <ArrowRight className="size-4" />
            </Button>
          </>
        )}

        {status === "email_sent" && (
          <>
            <h1 className="font-heading text-[28px] leading-tight font-extrabold tracking-[-0.5px]">
              Check your email
            </h1>

            <p className="mt-1.5 mb-6 text-[14.5px] text-muted-foreground">
              We sent a fresh verification link to {email}.
            </p>

            {email && (
              <Button
                variant="outline"
                className="w-full mb-3"
                isLoading={isResending}
                onClick={() => resendMutate(resendPayload(email))}
              >
                <RefreshCcw className="size-4" />
                Resend verification link
              </Button>
            )}

            <Button
              variant="ghost"
              className="w-full"
              onClick={() => router.push(loginLink)}
            >
              Back to login
            </Button>
          </>
        )}

        {/* ❌ ERROR */}
        {status === "error" && (
          <>
            <h1 className="font-heading text-[28px] leading-tight font-extrabold tracking-[-0.5px]">
              Verification failed
            </h1>

            <p className="mt-1.5 mb-6 text-[14.5px] text-muted-foreground">
              The link may be expired or invalid
            </p>

            {/* 🔥 RESEND BUTTON */}
            {email && (
              <Button
                variant="outline"
                className="w-full mb-3"
                isLoading={isResending}
                onClick={() => resendMutate(resendPayload(email))}
              >
                <RefreshCcw className="size-4" />
                Resend verification link
              </Button>
            )}

            {/* BACK */}
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => router.push(loginLink)}
            >
              Back to login
            </Button>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
