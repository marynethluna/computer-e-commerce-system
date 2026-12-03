import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AssistantAPI } from "../lib/api";
import {
  peso,
  imgSrc,
  FALLBACK_IMG,
  stockInfo,
  toneDot,
  toneText,
} from "../lib/format";
import { useSession } from "../context/SessionContext";
import AddToCartButton from "./AddToCartButton";
import MiniMarkdown from "../lib/miniMarkdown";
import { CloseIcon, TrashIcon, ArrowRight, ChatIcon, UserIcon } from "./Icons";
import { useChat } from "../context/ChatContext";

/**
 * HEXORA AI Shopping Assistant – floating chat (mounted once in App.jsx, so the conversation survives page changes).
 * Answers come from POST /api/chat/ask (Gemini + MongoDB vector search over the live catalogue). Product cards use
 * the database records returned by the API – price/stock/links never come from the AI text – and "Add to Cart" is
 * the shop's normal AddToCartButton (SessionContext.addToCart → /cart/add with server-side stock checks).
 *
 * The store's "Chat with us" button (bottom-right, every storefront page) opens this assistant. A person is one click
 * away: "Talk to a person" closes the assistant and opens the existing live-chat slide-over (ChatContext), which the
 * Support / Contact pages also open directly.
 */
const STORE_KEY = "hx_ai_chat";
const MAX_LEN = 500;
const STARTERS = [
  "Best GPU for 1440p gaming?",
  "Recommend a mechanical keyboard.",
  "Build me a PC setup.",
];
const GREETING =
  "Hi! I'm **HEXORA AI**. Ask me about parts, builds, prices and stock, delivery, payment or warranty – or any tech question. I recommend products from our current stock.";

const uid = () => Math.random().toString(36).slice(2, 10);
const load = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(STORE_KEY) || "[]");
    return Array.isArray(v)
      ? v.filter(
          (m) =>
            m &&
            typeof m.content === "string" &&
            ["user", "assistant"].includes(m.role),
        )
      : [];
  } catch {
    return [];
  }
};

/* ── icons (local – the assistant's own glyphs) ── */
const SparkIcon = (p) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9L12 3.5z" />
    <path d="M18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9z" />
  </svg>
);
const MinimizeIcon = (p) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M6 12h12" />
  </svg>
);
const SendIcon = (p) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...p}
  >
    <path d="M5 12h13M13 6l6 6-6 6" />
  </svg>
);

export default function ChatWidget() {
  const location = useLocation();
  const { adminTab } = useSession();
  const liveChat = useChat();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [messages, setMessages] = useState(load);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState(0);
  const [waitMs, setWaitMs] = useState(0); // how long the current question has been waiting (progress text)
  const [connecting, setConnecting] = useState(false); // API still starting → retrying automatically
  const feedRef = useRef(null);
  const inputRef = useRef(null);
  const launcherRef = useRef(null);
  const inFlight = useRef(false);
  const firstScroll = useRef(true); // jump (no animation) when the panel opens
  const titleId = useId();

  // The "Chat with us" launcher lives on the home page only ("/"). Elsewhere nothing is rendered.
  const onHome = location.pathname === "/";
  const visible = onHome && open && !minimized;
  // refs so async callbacks see the latest values (retry / minimize while waiting)
  const messagesRef = useRef(messages);
  const visibleRef = useRef(visible);
  useEffect(() => {
    messagesRef.current = messages;
    visibleRef.current = visible;
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(
        STORE_KEY,
        JSON.stringify(messages.filter((m) => m.role !== "error").slice(-40)),
      );
    } catch {
      /* storage full / disabled – the chat still works */
    }
  }, [messages]);

  // auto-scroll: a new answer is scrolled so its first line is visible (long replies + cards read top-down);
  // otherwise (your question, typing indicator) jump to the bottom
  useEffect(() => {
    if (!visible) return;
    const id = requestAnimationFrame(() => {
      const el = feedRef.current;
      if (!el) return;
      const last = messagesRef.current[messagesRef.current.length - 1];
      const node =
        !busy && last?.role === "assistant"
          ? el.querySelector(`[data-msg="${last.id}"]`)
          : null;
      const top = node ? Math.max(0, node.offsetTop - 12) : el.scrollHeight;
      el.scrollTo({ top, behavior: firstScroll.current ? "auto" : "smooth" });
      firstScroll.current = false;
    });
    return () => cancelAnimationFrame(id);
  }, [messages, busy, visible]);

  useEffect(() => {
    if (!busy) return undefined;
    const t0 = Date.now();
    setWaitMs(0);
    const t = setInterval(() => setWaitMs(Date.now() - t0), 500);
    return () => clearInterval(t);
  }, [busy]);

  useEffect(() => {
    if (visible) {
      setUnread(0);
      // don't pop the phone keyboard over the welcome screen
      if (window.matchMedia("(min-width: 640px)").matches)
        setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [visible]);

  // full-screen drawer on phones → lock the page behind it
  useEffect(() => {
    if (!visible || !window.matchMedia("(max-width: 639.98px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [visible]);

  const close = useCallback(() => {
    setOpen(false);
    setMinimized(false);
    setTimeout(() => launcherRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    if (!visible) firstScroll.current = true;
  }, [visible]);

  // leaving the home page (e.g. a product card in the chat was tapped) closes the panel;
  // the conversation itself is kept for this tab and is there again back on the home page
  useEffect(() => {
    if (!onHome) {
      setOpen(false);
      setMinimized(false);
    }
  }, [onHome]);

  // hand over to a person: the existing live chat (the AI conversation is kept for later)
  const talkToPerson = () => {
    setOpen(false);
    setMinimized(false);
    liveChat.open();
  };

  useEffect(() => {
    if (!visible) return;
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, close]);

  const send = useCallback(async (text) => {
    const message = String(text ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_LEN);
    if (!message || inFlight.current) return;
    inFlight.current = true;
    // history = previous successful turns only (errors aren't conversation)
    const history = messagesRef.current
      .filter((m) => m.role !== "error")
      .slice(-12)
      .map(({ role, content }) => ({ role, content: content.slice(0, 1500) }));
    setMessages((ms) => [
      ...ms.filter((m) => m.role !== "error"),
      { id: uid(), role: "user", content: message },
    ]);
    setInput("");
    setBusy(true);
    try {
      // the API may still be starting (dev server) → retry quietly for ~15 s before showing an error
      let d;
      for (let attempt = 0; ; attempt++) {
        try {
          d = await AssistantAPI.ask(message, history);
          break;
        } catch (e) {
          if (e?.data?.code !== "API_STARTING" || attempt >= 5) throw e;
          setConnecting(true);
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
      setMessages((ms) => [
        ...ms,
        {
          id: uid(),
          role: "assistant",
          content: String(d?.reply || ""),
          products: Array.isArray(d?.products) ? d.products : [],
        },
      ]);
      if (!visibleRef.current || document.hidden) setUnread((n) => n + 1);
    } catch (e) {
      const msg =
        e?.status === 429
          ? e.message ||
            "You're sending questions a bit fast – please wait a moment."
          : e?.status && e.status < 500 && e.status !== 404
            ? e.message
            : e?.data?.message ||
              "Sorry, I couldn't reach the assistant. Check your connection and try again.";
      setMessages((ms) => [
        ...ms,
        { id: uid(), role: "error", content: msg, retry: message },
      ]);
    } finally {
      inFlight.current = false;
      setConnecting(false);
      setBusy(false);
    }
  }, []);

  const retry = (m) => {
    // drop the failed question + its error, then ask again
    const ms = messagesRef.current;
    const i = ms.findIndex((x) => x.id === m.id);
    messagesRef.current = ms.slice(0, Math.max(0, i - 1));
    setMessages(messagesRef.current);
    send(m.retry);
  };

  const clear = () => {
    if (busy) return;
    setMessages([]);
    setInput("");
    inputRef.current?.focus();
  };

  if (!onHome) return null;

  const launcherBottom = "bottom-4 sm:bottom-6";

  return (
    <div className="hx-ai">
      {/* ── launcher (closed): the store's "Chat with us" button ── */}
      {!open && !liveChat.isOpen && (
        <div className={`group fixed right-4 z-40 sm:right-6 ${launcherBottom}`}>
          <button
            ref={launcherRef}
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Chat with us – ask HEXORA AI"
            aria-haspopup="dialog"
            className="relative flex items-center gap-2.5 rounded-full border border-line bg-surface p-3.5 text-sm font-medium text-fg shadow-float transition-colors hover:border-primary-soft-line hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ai-accent) md:px-4 md:py-3"
          >
            <ChatIcon className="h-5 w-5 text-primary" />
            <span className="hidden md:inline">Chat with us</span>
            {unread > 0 && (
              <span
                className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-danger px-1 text-[10px] font-semibold text-white"
                aria-label={`${unread} new`}
              >
                {unread}
              </span>
            )}
          </button>
          <span
            role="tooltip"
            className="pointer-events-none absolute bottom-[calc(100%+8px)] right-0 hidden whitespace-nowrap rounded-lg bg-(--ai-text) px-2.5 py-1.5 text-xs font-medium text-(--ai-bg) opacity-0 shadow-(--ai-shadow) transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 sm:block"
          >
            Ask HEXORA AI
          </span>
        </div>
      )}

      {/* ── minimized bar (desktop) – phones just show the launcher ── */}
      {open && minimized && !liveChat.isOpen && (
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className={`fixed right-4 z-40 flex h-12 items-center gap-2.5 rounded-full border border-(--ai-line) bg-(--ai-bg) pl-2 pr-4 text-sm font-medium text-(--ai-text) shadow-(--ai-shadow) sm:right-6 ${launcherBottom}`}
          aria-label={`Restore HEXORA Tech Assistant${unread ? ` – ${unread} new` : ""}`}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-(--ai-accent-fill) text-(--ai-on-accent)">
            <SparkIcon className="h-4 w-4" />
          </span>
          <span className="hidden sm:inline">HEXORA Tech Assistant</span>
          {busy ? (
            <span className="text-xs text-(--ai-muted)">typing…</span>
          ) : unread > 0 ? (
            <span className="rounded-full bg-danger px-1.5 text-[10px] font-semibold text-white">
              {unread}
            </span>
          ) : (
            <span
              className="h-2 w-2 rounded-full bg-success"
              aria-hidden="true"
            />
          )}
        </button>
      )}

      {/* ── panel: 380×560 card on desktop, full-screen drawer below 640px ── */}
      {visible && (
        <section
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className={`hx-ai__panel fixed inset-0 z-[60] flex flex-col overflow-hidden bg-(--ai-bg) text-(--ai-text) sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[600px] sm:max-h-[calc(100dvh-72px-40px)] sm:w-[400px] sm:rounded-2xl sm:border sm:border-(--ai-line) sm:shadow-(--ai-shadow)`}
        >
          {/* header */}
          <header className="flex items-center gap-3 border-b border-(--ai-line) px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-(--ai-card)">
              <img
                src="/brand/hexora-mark-light.png"
                alt=""
                className="h-6 w-auto dark:hidden"
              />
              <img
                src="/brand/hexora-mark-dark.png"
                alt=""
                className="hidden h-6 w-auto dark:block"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[10px] font-semibold uppercase tracking-[0.18em] text-(--ai-accent)">
                HEXORA TECH
              </p>
              <h2
                id={titleId}
                className="truncate font-display text-[15px] font-semibold leading-tight"
              >
                HEXORA Tech Assistant
              </h2>
              <p className="flex items-center gap-1.5 text-[11px] text-(--ai-muted)">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-success"
                  aria-hidden="true"
                />{" "}
                Online · answers from live stock
              </p>
            </div>
            <div className="flex items-center gap-0.5 text-(--ai-muted)">
              <HeaderBtn
                label="Clear conversation"
                onClick={clear}
                disabled={busy || !messages.length}
              >
                <TrashIcon className="h-[18px] w-[18px]" />
              </HeaderBtn>
              <HeaderBtn
                label="Minimize"
                onClick={() => setMinimized(true)}
                className="hidden sm:flex"
              >
                <MinimizeIcon className="h-5 w-5" />
              </HeaderBtn>
              <HeaderBtn label="Close assistant" onClick={close}>
                <CloseIcon className="h-5 w-5" />
              </HeaderBtn>
            </div>
          </header>

          {/* feed */}
          <div
            ref={feedRef}
            className="hx-ai__feed relative flex-1 space-y-4 overflow-y-auto px-3.5 py-4"
            aria-live="polite"
            aria-relevant="additions"
            aria-busy={busy}
          >
            <AssistantRow>
              <Bubble role="assistant">
                <MiniMarkdown text={GREETING} />
              </Bubble>
              {!messages.length && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-(--ai-muted)">
                    Try asking
                  </p>
                  {STARTERS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      disabled={busy}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-(--ai-line) bg-(--ai-bg) px-3.5 py-2.5 text-left text-[13px] font-medium text-(--ai-text) transition-colors hover:border-(--ai-accent) hover:text-(--ai-accent) disabled:opacity-50"
                    >
                      {s}
                      <ArrowRight className="h-4 w-4 shrink-0 opacity-60" />
                    </button>
                  ))}
                </div>
              )}
            </AssistantRow>

            {messages.map((m) =>
              m.role === "user" ? (
                <Bubble key={m.id} role="user">
                  {m.content}
                </Bubble>
              ) : m.role === "error" ? (
                <AssistantRow key={m.id}>
                  <div
                    role="alert"
                    className="rounded-2xl rounded-tl-md border border-danger-line bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger"
                  >
                    <p>{m.content}</p>
                    {m.retry && (
                      <button
                        type="button"
                        onClick={() => retry(m)}
                        disabled={busy}
                        className="mt-1.5 text-xs font-medium underline underline-offset-2 disabled:opacity-50"
                      >
                        Try again
                      </button>
                    )}
                  </div>
                </AssistantRow>
              ) : (
                <AssistantRow key={m.id} data-msg={m.id}>
                  <Bubble role="assistant">
                    <MiniMarkdown text={m.content} />
                  </Bubble>
                  {m.products?.length > 0 && (
                    <ul className="space-y-2" aria-label="Products mentioned">
                      {m.products.map((p) => (
                        <ProductCardMini
                          key={p.id}
                          p={p}
                          adminTab={adminTab}
                          onNavigate={() =>
                            window.matchMedia("(max-width: 639.98px)")
                              .matches && setOpen(false)
                          }
                        />
                      ))}
                    </ul>
                  )}
                </AssistantRow>
              ),
            )}

            {busy && (
              <AssistantRow>
                <div
                  className="flex w-fit items-center gap-2.5 rounded-2xl rounded-tl-md bg-(--ai-card) px-3.5 py-2.5"
                  role="status"
                >
                  <span className="flex items-center gap-1" aria-hidden="true">
                    <span className="hx-ai__dot h-1.5 w-1.5 rounded-full bg-(--ai-muted)" />
                    <span className="hx-ai__dot h-1.5 w-1.5 rounded-full bg-(--ai-muted)" />
                    <span className="hx-ai__dot h-1.5 w-1.5 rounded-full bg-(--ai-muted)" />
                  </span>
                  <span className="text-xs text-(--ai-muted)">
                    {progressText(waitMs, connecting)}
                  </span>
                </div>
              </AssistantRow>
            )}
          </div>

          {/* input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-(--ai-line) px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"
          >
            <div className="flex items-end gap-2 rounded-xl border border-(--ai-line) bg-(--ai-card) py-1.5 pl-3.5 pr-1.5 focus-within:border-(--ai-accent)">
              <label htmlFor={`${titleId}-input`} className="sr-only">
                Message HEXORA AI
              </label>
              <textarea
                id={`${titleId}-input`}
                ref={inputRef}
                rows={1}
                value={input}
                maxLength={MAX_LEN}
                disabled={busy}
                placeholder="Ask HEXORA AI anything..."
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                className="max-h-28 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-sm text-(--ai-text) outline-none placeholder:text-(--ai-muted) disabled:opacity-60 [field-sizing:content]"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-(--ai-accent-fill) text-(--ai-on-accent) transition-opacity disabled:opacity-35"
              >
                <SendIcon className="h-[18px] w-[18px]" />
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 pl-1">
              <span className="min-w-0 text-[10.5px] leading-tight text-(--ai-muted)">
                {input.length > MAX_LEN - 80
                  ? `${input.length}/${MAX_LEN} characters`
                  : "AI can make mistakes."}
              </span>
              <button
                type="button"
                onClick={talkToPerson}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-(--ai-line-strong) bg-(--ai-card) px-3 text-xs font-medium text-(--ai-text) transition-colors hover:border-(--ai-accent) hover:text-(--ai-accent) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ai-accent)"
              >
                <UserIcon className="h-3.5 w-3.5" />
                Talk to a person
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function HeaderBtn({ label, children, className = "flex", ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${className} h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-(--ai-card) hover:text-(--ai-text) disabled:pointer-events-none disabled:opacity-35`}
      {...rest}
    >
      {children}
    </button>
  );
}

/** What the assistant is doing while you wait (the server steps take roughly this long). */
function progressText(ms, connecting) {
  if (connecting) return "Connecting to the server…";
  if (ms < 1500) return "Searching our catalogue…";
  if (ms < 4000) return "Checking prices and stock…";
  if (ms < 12000) return "Writing an answer…";
  return "Still working – the AI service is busy…";
}

/** Assistant message row: small HEXORA mark + the bubble (and its product cards) lined up beside it. */
function AssistantRow({ children, ...rest }) {
  return (
    <div className="flex items-start gap-2.5 pr-2" {...rest}>
      <span
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-(--ai-card)"
        aria-hidden="true"
      >
        <img src="/brand/hexora-mark-light.png" alt="" className="h-4 w-auto dark:hidden" />
        <img src="/brand/hexora-mark-dark.png" alt="" className="hidden h-4 w-auto dark:block" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">{children}</div>
    </div>
  );
}

function Bubble({ role, children }) {
  return role === "user" ? (
    <div className="flex justify-end pl-12">
      <p className="whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-(--ai-accent-fill) px-3.5 py-2 text-sm leading-relaxed text-(--ai-on-accent)">
        {children}
      </p>
    </div>
  ) : (
    <div className="w-fit max-w-full break-words rounded-2xl rounded-tl-md bg-(--ai-card) px-3.5 py-2.5 text-sm leading-relaxed text-(--ai-text)">
      {children}
    </div>
  );
}

/** Recommended product (database record from the API – never parsed from the AI text). */
function ProductCardMini({ p, adminTab, onNavigate }) {
  const stock = stockInfo(p.stock);
  const href = p.url || `/product/${p.slug || p.id}`;
  return (
    <li className="flex gap-3 rounded-xl border border-(--ai-line) bg-(--ai-bg) p-2">
      <Link
        to={href}
        onClick={onNavigate}
        className="flex h-16 w-16 shrink-0 items-center justify-center self-center overflow-hidden rounded-lg bg-white p-1.5"
        tabIndex={-1}
        aria-hidden="true"
      >
        <img
          src={imgSrc(p)}
          alt=""
          loading="lazy"
          className="h-full w-full object-contain"
          onError={(e) => {
            e.currentTarget.src = FALLBACK_IMG;
          }}
        />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link
          to={href}
          onClick={onNavigate}
          className="line-clamp-2 text-[13px] font-medium leading-snug text-(--ai-text) hover:text-(--ai-accent)"
        >
          {p.name}
        </Link>
        {(p.brand || p.category) && (
          <p className="truncate text-[11px] text-(--ai-muted)">
            {[p.brand, p.category].filter(Boolean).join(" · ")}
          </p>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-sm font-semibold text-(--ai-text)">
            {peso(p.price)}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${toneText[stock.tone]}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${toneDot[stock.tone]}`}
              aria-hidden="true"
            />
            {stock.label}
          </span>
        </div>
        <div className="mt-auto flex gap-1.5 pt-1.5">
          {adminTab ? (
            <Link
              to={href}
              onClick={onNavigate}
              className="btn h-8 flex-1 border border-(--ai-line) text-xs font-medium text-(--ai-text)"
            >
              View product
            </Link>
          ) : (
            <>
              <AddToCartButton
                productId={p.id}
                disabled={!p.in_stock || p.stock <= 0}
                className="h-8! flex-1 text-xs! font-medium"
              />
              <Link
                to={href}
                onClick={onNavigate}
                className="btn h-8 shrink-0 border border-(--ai-line) px-3 text-xs font-medium text-(--ai-text) hover:border-(--ai-accent)"
                aria-label={`View ${p.name}`}
              >
                View
              </Link>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
