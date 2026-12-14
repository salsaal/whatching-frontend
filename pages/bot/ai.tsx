"use client";

import { useEffect } from "react";

import { AiUsageCard } from "@/components/bot/AiUsageCard";
import BotLayout from "@/components/bot/BotLayout";
import { AiRepliesCard } from "@/components/bot/BotSwitches";
import { KnowledgeTestButton } from "@/components/bot/KnowledgeTestDialog";
import { KnowledgeBaseSection } from "@/components/settings/KnowledgeBaseSection";
import { useCurrentMembership } from "@/hooks/useCurrentMembership";

function BotAiTab() {
  const { isOwner } = useCurrentMembership();

  // The page renders behind the permission gate, after the browser's own
  // #hash jump has already happened -- so jump to #knowledge / #usage here.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <AiRepliesCard />

      <section
        id="knowledge"
        className="scroll-mt-24 rounded-lg bg-white p-5 shadow-xs"
      >
        <KnowledgeBaseSection
          title="What the AI knows"
          description="The AI only answers from what you add here."
          headerActions={<KnowledgeTestButton label="Try a question" />}
        />
      </section>

      {isOwner && <AiUsageCard />}
    </div>
  );
}

export default function BotAiPage() {
  return (
    <BotLayout activeTab="ai">
      <BotAiTab />
    </BotLayout>
  );
}
