import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithToolCalls } from "ai";
import { parseResponse } from "hono/client";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { StitchModelProvider } from "../../builder-worker/stitch/stitch-model-routes";
import { builderApiClient } from "../builder-api/builder-api-client";
import { useBuilderApiData } from "../builder-api/use-builder-api-data";
import { Button } from "../builder-ui/Button";
import { Input } from "../builder-ui/Input";
import { Notice } from "../builder-ui/Notice";
import { createStitchChatTransport, stitchModel, type StitchMessage, type StitchState } from "./stitch-agent";

/** Within this many pixels of the bottom, the chat follows new text; further up, the member is reading. */
const FOLLOW_NEW_TEXT_WITHIN_PX = 80;

/** What each file tool says while it runs and once it's done, as hosted's file operation lines say it. */
const FILE_OPERATION_VERBS = {
  readFile: ["Reading", "Read"],
  replaceInFile: ["Editing", "Edited"],
  editFile: ["Rewriting", "Rewrote"],
  createFile: ["Creating", "Created"],
} as const;

type StitchMessagePart = StitchMessage["parts"][number];
type FileOperationPart = Extract<StitchMessagePart, { type: `tool-${keyof typeof FILE_OPERATION_VERBS}` }>;
type AskChoicePart = Extract<StitchMessagePart, { type: "tool-askChoice" }>;

/**
 * Hosted's Stitch: the chat in the file editor's Stitch tab. The agent and
 * its tools run here; the builder only relays the model's answers. The
 * conversation lasts while the page is open, as in hosted.
 */
export function StitchPanel(stitchState: StitchState) {
  const modelProvider = useBuilderApiData(async () => (await parseResponse(builderApiClient.stitch.$get())).modelProvider, "stitch-model-provider");
  if (!modelProvider.data) return modelProvider.loadError ? <Notice tone="error">{modelProvider.loadError}</Notice> : null;
  return <StitchChat modelProvider={modelProvider.data} {...stitchState} />;
}

function StitchChat({ modelProvider, conversation, fileAccess }: StitchState & { modelProvider: StitchModelProvider }) {
  // The agent reads the editor as it is when it runs, not as it was when the chat began.
  const currentState = useRef<StitchState>({ conversation, fileAccess });
  useEffect(() => {
    currentState.current = { conversation, fileAccess };
  });
  const [turnEdits] = useState(() => new Map<string, string>());
  const [transport] = useState(() => createStitchChatTransport(stitchModel(modelProvider), () => currentState.current, turnEdits));
  const { messages, sendMessage, status, error, addToolOutput } = useChat<StitchMessage>({
    transport,
    // Once the member answers askChoice, the agent carries on.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
  });
  const [draftMessage, setDraftMessage] = useState("");
  const chatBox = useRef<HTMLDivElement>(null);
  const followNewText = useRef(true);
  const working = status === "submitted" || status === "streaming";
  const awaitingAnswer = messages.some((message) =>
    message.parts.some((part) => part.type === "tool-askChoice" && (part.state === "input-streaming" || part.state === "input-available")),
  );

  useEffect(() => {
    if (followNewText.current) chatBox.current?.scrollTo({ top: chatBox.current.scrollHeight });
  }, [messages, status]);

  function sendDraftMessage(submitEvent?: FormEvent) {
    submitEvent?.preventDefault();
    const messageText = draftMessage.trim();
    if (!messageText || working || awaitingAnswer) return;
    turnEdits.clear();
    setDraftMessage("");
    followNewText.current = true;
    void sendMessage({ text: messageText });
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div
        ref={chatBox}
        onScroll={(scrollEvent) => {
          const { scrollHeight, scrollTop, clientHeight } = scrollEvent.currentTarget;
          followNewText.current = scrollHeight - scrollTop - clientHeight < FOLLOW_NEW_TEXT_WITHIN_PX;
        }}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3"
      >
        {messages.length === 0 && (
          <p className="px-1 text-xs text-neutral-500">
            Ask me to edit any file in this site. All edits land in your editor as pending changes — review them and click Save to apply.
          </p>
        )}
        {messages.map((message) => (
          <StitchMessageView
            key={message.id}
            message={message}
            onAnswer={(toolCallId, answer) => void addToolOutput({ tool: "askChoice", toolCallId, output: answer })}
          />
        ))}
        {error && <Notice tone="error">{error.message}</Notice>}
      </div>
      <form onSubmit={sendDraftMessage} className="relative border-t border-neutral-200 px-2 py-2">
        <textarea
          value={draftMessage}
          onChange={(changeEvent) => setDraftMessage(changeEvent.target.value)}
          onKeyDown={(keyEvent) => {
            if (keyEvent.key === "Enter" && !keyEvent.shiftKey && !keyEvent.nativeEvent.isComposing) sendDraftMessage(keyEvent);
          }}
          placeholder="What are we doing today?"
          rows={1}
          className="block w-full resize-none overflow-y-auto rounded border border-neutral-300 py-1.5 pl-3 pr-10 text-sm leading-5 focus:border-neutral-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draftMessage.trim() || working || awaitingAnswer}
          aria-label="Send"
          className="absolute bottom-3 right-3 flex h-7 w-7 items-center justify-center rounded bg-neutral-900 text-white transition-colors hover:bg-neutral-700 disabled:pointer-events-none disabled:bg-neutral-200 disabled:text-neutral-400"
        >
          {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
        </button>
      </form>
    </div>
  );
}

function StitchMessageView({ message, onAnswer }: { message: StitchMessage; onAnswer: (toolCallId: string, answer: string) => void }) {
  if (message.role === "user") {
    const messageText = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("");
    return <p className="ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-lg bg-neutral-900 px-3 py-2 text-sm text-white">{messageText}</p>;
  }
  return (
    <div className="space-y-2">
      {message.parts.map((part, partIndex) => {
        if (part.type === "text") {
          return part.text.trim() ? (
            <p key={partIndex} className="max-w-[90%] whitespace-pre-wrap rounded-lg bg-neutral-100 px-3 py-2 text-sm text-neutral-900">
              {part.text}
            </p>
          ) : null;
        }
        if (part.type === "tool-askChoice") return <AskChoiceCard key={part.toolCallId} part={part} onAnswer={onAnswer} />;
        if (part.type === "tool-readFile" || part.type === "tool-editFile" || part.type === "tool-replaceInFile" || part.type === "tool-createFile") {
          return <FileOperationLine key={part.toolCallId} part={part} />;
        }
        return null;
      })}
    </div>
  );
}

/** A file tool's line: what it's doing, what it did, or why it skipped the file. */
function FileOperationLine({ part }: { part: FileOperationPart }) {
  const [doingVerb, doneVerb] = FILE_OPERATION_VERBS[part.type.slice("tool-".length) as keyof typeof FILE_OPERATION_VERBS];
  const filePath = <code className="text-[11px]">{part.input?.path ?? "…"}</code>;
  if (part.state === "output-available" && part.output.ok) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-neutral-600">
        <Check className="h-3.5 w-3.5 text-emerald-600" /> {doneVerb} {filePath}
      </p>
    );
  }
  if (part.state === "output-available" || part.state === "output-error") {
    const reason = part.state === "output-error" ? part.errorText : part.output.ok ? "" : part.output.reason;
    return (
      <p className="text-xs text-red-700">
        Skipped {filePath}: {reason}
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 text-xs text-neutral-500">
      <Loader2 className="h-3.5 w-3.5 animate-spin" /> {doingVerb} {filePath}
    </p>
  );
}

/** Hosted's choice card: the question, an option per button, and an answer of the member's own. */
function AskChoiceCard({ part, onAnswer }: { part: AskChoicePart; onAnswer: (toolCallId: string, answer: string) => void }) {
  const [customAnswer, setCustomAnswer] = useState("");
  if (part.state === "input-streaming" || !part.input) return null;
  const { question, options } = part.input;
  if (part.state === "output-available") {
    return (
      <p className="text-xs text-neutral-500">
        {question} <span className="font-medium text-neutral-800">{part.output}</span>
      </p>
    );
  }
  return (
    <div className="space-y-2 rounded-md border border-neutral-200 p-3 text-sm">
      <p className="font-medium text-neutral-900">{question}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button key={option} size="sm" variant="secondary" onClick={() => onAnswer(part.toolCallId, option)}>
            {option}
          </Button>
        ))}
      </div>
      <form
        onSubmit={(submitEvent) => {
          submitEvent.preventDefault();
          if (customAnswer.trim()) onAnswer(part.toolCallId, customAnswer.trim());
        }}
      >
        <Input value={customAnswer} onChange={(changeEvent) => setCustomAnswer(changeEvent.target.value)} placeholder="Custom answer…" className="h-8 text-sm" />
      </form>
    </div>
  );
}
