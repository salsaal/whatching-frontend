import { checkWindow } from "@/lib/functions/_helpers.lib";
import { Archivo, Inter } from "next/font/google";
import Head from "next/head";
import { useRouter } from "next/router";

import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
  QueryKey
} from "@tanstack/react-query";
import type { AppContext, AppProps } from "next/app";
import App from "next/app";
import React from "react";
import { toast, Toaster } from "sonner";
import "@/styles/globals.css";
import "@xyflow/react/dist/style.css";
import { ApiResponse } from "@/client-api/types/api";
import { CurrentMembership } from "@/client-api/types/organizations.type";
import { RealtimeProvider } from "@/components/app/RealtimeProvider";
import RouteGuard from "@/components/auth/RouteGuard";
import { AppErrorBoundary } from "@/components/shared/AppErrorBoundary";
import { humanizeBillingMessage } from "@/lib/billing";
import { describePermission } from "@/lib/permissions";
import { initSentry } from "@/lib/sentry";
import { isShopifyPath } from "@/lib/shopify";
import { NuqsAdapter } from "nuqs/adapters/next/pages";

// Module scope so this also runs on the very first client render, not just
// after some later effect -- initSentry() itself no-ops server-side and
// when NEXT_PUBLIC_SENTRY_DSN isn't set.
initSentry();

interface ErrorData {
  response: {
    status?: number;
    data: {
      message: string;
      requiredRoles?: string[];
      requiredPermission?: string;
    };
  };
}

// A 403 means "not allowed", never "logged out" -- only 401 ends a session,
// and the axios interceptor handles that. The friendly wording is built from
// the backend's requiredRoles/requiredPermission when present.
const isForbidden = (error: unknown) =>
  (error as ErrorData)?.response?.status === 403;

const forbiddenMessage = (error: unknown) => {
  const data = (error as ErrorData)?.response?.data;
  if (data?.requiredRoles?.includes("owner")) {
    return "Only the workspace owner can do this.";
  }
  if (data?.requiredPermission) {
    const schema = queryClient
      .getQueriesData<CurrentMembership>({ queryKey: ["membership"] })
      .map(([, membership]) => membership?.permissionSchema)
      .find(Boolean);
    return `You need ${describePermission(
      data.requiredPermission,
      schema
    )} access. Ask your workspace owner.`;
  }
  return data?.message || "You don't have permission to do this.";
};

// Only mutations (user actions) toast on 403. A background query that 403s
// just leaves its widget hidden -- otherwise one stray ungated query would
// toast on every page. One id still collapses rapid repeat clicks.
const FORBIDDEN_TOAST_ID = "forbidden";

type PageMeta = {
  title: string;
  description: string;
};

const defaultMeta: PageMeta = {
  title: "Whatching | WhatsApp and Instagram Automation",
  description:
    "Manage WhatsApp broadcasts, shared inbox conversations, automation flows, templates, contacts, and analytics from Whatching."
};

const pageMeta: Record<string, PageMeta> = {
  "/": defaultMeta,
  "/analytics": {
    title: "Analytics | Whatching",
    description:
      "Track message activity, contact growth, conversation status, broadcasts, and channel performance in Whatching."
  },
  "/auth/forgot-password": {
    title: "Forgot Password | Whatching",
    description: "Reset access to your Whatching account."
  },
  "/auth/login": {
    title: "Login | Whatching",
    description:
      "Sign in to Whatching to manage customer conversations and automation."
  },
  "/auth/reset-password": {
    title: "Reset Password | Whatching",
    description: "Create a new password for your Whatching account."
  },
  "/auth/signup": {
    title: "Create Account | Whatching",
    description:
      "Create a Whatching account for WhatsApp marketing, automation, and shared inbox workflows."
  },
  "/auth/verify": {
    title: "Verify Account | Whatching",
    description: "Verify your email address to activate Whatching."
  },
  "/broadcasts": {
    title: "Broadcasts | Whatching",
    description:
      "Create, schedule, monitor, and retry WhatsApp template broadcasts."
  },
  "/broadcasts/[broadcastId]": {
    title: "Broadcast Details | Whatching",
    description:
      "Review recipient delivery, read, failure, and retry details for a WhatsApp broadcast."
  },
  "/contacts": {
    title: "Contacts | Whatching",
    description: "Your contacts, tags, imports and exports."
  },
  "/conversations": {
    title: "Conversations | Whatching",
    description:
      "Handle WhatsApp and Instagram conversations with bot, agent, status, and queue visibility."
  },
  "/bot/flows": {
    title: "Bot Flows | Whatching",
    description:
      "Build, publish, and assign visual WhatsApp automation flows by workspace or phone number."
  },
  "/bot/flows/[canvasId]": {
    title: "Flow Builder | Whatching",
    description:
      "Edit WhatsApp automation blocks, routing, follow-ups, media, locations, and publish checks."
  },
  "/bot/ai": {
    title: "AI Assistant | Whatching",
    description:
      "Turn AI replies on or off, manage and test the knowledge base the AI answers from, and track AI token usage."
  },
  "/bot/settings": {
    title: "Bot Settings | Whatching",
    description:
      "Turn the WhatsApp bot on or off, configure spam protection, and manage menu, opt-in, and opt-out keywords."
  },
  "/instagram": {
    title: "Instagram | Whatching",
    description:
      "Configure Instagram automation, comment rules, media responses, and agent handoff flows."
  },
  "/instagram/comments": {
    title: "Instagram Comment Replies | Whatching",
    description:
      "Reply to comments on your Instagram posts, publicly and by private message."
  },
  "/instagram/dms": {
    title: "Instagram DMs | Whatching",
    description:
      "Choose the flow that answers your Instagram DMs, and build new ones."
  },
  "/instagram/settings": {
    title: "Instagram Settings | Whatching",
    description:
      "Instagram DMs on or off, AI replies, spam protection, menu words and the handoff message."
  },
  "/instagram/[canvasId]": {
    title: "Instagram Flow Builder | Whatching",
    description: "Edit visual Instagram automation workflows in Whatching."
  },
  "/media": {
    title: "Media Library | Whatching",
    description:
      "Upload and manage approved media assets for templates, broadcasts, and automation."
  },
  "/plans": {
    title: "Plans | Whatching",
    description: "Compare Basic and Pro and choose a plan."
  },
  "/campaigns": {
    title: "Meta Ads | Whatching",
    description:
      "See which Facebook and Instagram ads bring people into your chats, and choose what they get back."
  },
  "/checkout": {
    title: "Checkout | Whatching",
    description: "What you pay today and each month, then pay."
  },
  "/congratulations": {
    title: "Plan Purchased | Whatching",
    description:
      "Your Whatching plan purchase is being confirmed. Continue to the dashboard or billing settings."
  },
  "/workspaces": {
    title: "Workspaces | Whatching",
    description: "Choose or create a workspace for WhatsApp and Instagram."
  },
  "/overview": {
    title: "Overview | Whatching",
    description:
      "Review setup, integration health, message limits, and broadcast readiness."
  },
  "/account": {
    title: "Profile | Whatching",
    description: "Manage your Whatching profile and account details."
  },
  "/account/security": {
    title: "Change password | Whatching",
    description: "Change the password for your Whatching login."
  },
  "/reset-password/[token]": {
    title: "Reset Password | Whatching",
    description: "Set a new password for your Whatching account."
  },
  "/settings": {
    title: "Settings | Whatching",
    description: "Manage team members, billing, AI knowledge, and support."
  },
  "/invite/[token]": {
    title: "Join a team | Whatching",
    description: "Accept an invite to a Whatching workspace."
  },
  "/settings/agents": {
    title: "Agents and Permissions | Whatching",
    description:
      "Invite, edit, and manage team permissions for your Whatching workspace."
  },
  "/settings/billing": {
    title: "Plan & billing | Whatching",
    description: "Your plan, what you pay, what's included and your invoices."
  },
  "/settings/general": {
    title: "General Settings | Whatching",
    description: "Your business name and timezone on Whatching."
  },
  "/settings/quick-replies": {
    title: "Quick Replies | Whatching",
    description:
      "Save answers your team can drop into any WhatsApp or Instagram chat by typing /."
  },
  "/store": {
    title: "Store | Whatching",
    description:
      "Connect your WooCommerce store and send order updates on WhatsApp."
  },
  "/store/woocommerce/return": {
    title: "Store | Whatching",
    description: "Finishing your store connection."
  },
  "/shopify": {
    title: "Whatching",
    description: "Send order updates to your Shopify customers on WhatsApp."
  },
  "/settings/help": {
    title: "Help and Support | Whatching",
    description:
      "Create support tickets and attach screenshots for help from the Whatching team."
  },
  "/templates": {
    title: "Templates | Whatching",
    description:
      "Manage WhatsApp templates, media requirements, approval status, and quick reply routing."
  },
  "/templates/[templateId]": {
    title: "Template Details | Whatching",
    description:
      "Review WhatsApp template content, approval state, media, and routing details."
  },
  "/templates/create": {
    title: "Create Template | Whatching",
    description:
      "Create and submit WhatsApp message templates with variables, media, buttons, and location details."
  },
  "/verify/[token]": {
    title: "Verify Account | Whatching",
    description: "Complete email verification for your Whatching account."
  }
};

const getPageMeta = (pathname: string) => pageMeta[pathname] || defaultMeta;

/**
 * It suppresses the useLayoutEffect warning when running in SSR mode
 */
function fixSSRLayout() {
  // suppress useLayoutEffect (and its warnings) when not running in a browser
  // hence when running in SSR mode
  if (!checkWindow()) {
    React.useLayoutEffect = () => {
      // console.log("layout effect")
    };
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      retry: 0
    }
  },
  mutationCache: new MutationCache({
    onSuccess: (data: unknown, _v, _c, mutation) => {
      const apiData = data as ApiResponse;
      if (mutation.meta?.showToast !== false && apiData.message) {
        toast.success(humanizeBillingMessage(apiData.message));
      }
    },
    onError: (res, _v, _c, mutation) => {
      // Mirrors onSuccess's showToast opt-out above -- a mutation with its
      // own onError toast (often a more specific message than the raw API
      // error) previously always got a second, generic toast from here too.
      if (mutation.meta?.showToast === false) return;

      if (isForbidden(res)) {
        toast.error(forbiddenMessage(res), { id: FORBIDDEN_TOAST_ID });
        return;
      }

      const result = res as unknown as ErrorData;
      if (result?.response?.data?.message) {
        toast.error(humanizeBillingMessage(result.response.data.message));
      } else {
        toast.error("An error occurred while processing your request.");
      }
    },
    onSettled: (_data, _error, _variables, _context, mutation) => {
      if (mutation?.meta?.invalidateQueries) {
        queryClient.invalidateQueries({
          queryKey: mutation?.meta?.invalidateQueries as QueryKey,
          refetchType: "all"
        });
      }
    }
  })
});
export const archivo = Archivo({
  display: "swap",
  variable: "--font-archivo",
  subsets: ["latin"]
});
export const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"]
});
export default function CustomApp({ Component, pageProps }: AppProps) {
  fixSSRLayout();
  const router = useRouter();
  const meta = getPageMeta(router.pathname);
  const page = (
    <AppErrorBoundary resetKey={router.asPath}>
      <Component {...pageProps} />
    </AppErrorBoundary>
  );

  return (
    <main className={`${archivo.variable} ${inter.variable}`}>
      <Head>
        <title>{meta.title}</title>
        <meta name="description" content={meta.description} />
        <meta property="og:title" content={meta.title} />
        <meta property="og:description" content={meta.description} />
        <meta property="og:site_name" content="Whatching" />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={meta.title} />
        <meta name="twitter:description" content={meta.description} />
      </Head>
      <QueryClientProvider client={queryClient}>
        <NuqsAdapter>
          <Toaster richColors position="top-right" />
          {/* Inside Shopify admin there's no Whatching login: each request
              carries a Shopify ID token instead. */}
          {isShopifyPath(router.pathname) ? (
            page
          ) : (
            <RouteGuard>
              <RealtimeProvider>{page}</RealtimeProvider>
            </RouteGuard>
          )}
        </NuqsAdapter>
      </QueryClientProvider>
    </main>
  );
}

CustomApp.getInitialProps = async (context: AppContext) => {
  // // const client = initializeApollo({ headers: context.ctx.req?.headers });
  // // resetServerContext();
  const appProps = await App.getInitialProps(context);

  return { ...appProps };
};
