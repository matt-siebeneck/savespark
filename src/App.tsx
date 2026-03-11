import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Zap,
  Bookmark,
  Plus,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  Link2,
  Image,
  MessageSquare,
  ChevronRight,
  Search,
  Settings,
  X,
  Flame,
  ShoppingCart,
  Wrench,
  BookOpen,
  Lightbulb,
  TrendingUp,
  Play,
  AlertCircle,
  Trash2,
  RefreshCw,
  Archive,
  Loader2,
  Copy,
  Check,
  ChevronDown,
  ArrowLeft,
} from "lucide-react";

// ─── Config ──────────────────────────────────────────────────────────────────

const PROCESS_WEBHOOK = "https://mattsiebeneck.app.n8n.cloud/webhook-test/savespark-process";
const EXECUTE_WEBHOOK = "https://mattsiebeneck.app.n8n.cloud/webhook-test/savespark-execute";
const STORAGE_KEY = "savespark-items-v3";

// ─── Types ───────────────────────────────────────────────────────────────────

type SaveCategory = "tool" | "idea" | "recipe" | "article" | "product" | "tutorial" | "strategy" | "inspiration";
type ActionStatus = "new" | "in_progress" | "done" | "archived";

interface ActionItem {
  label: string;
  type: "navigate" | "build" | "research" | "purchase" | "save";
  url?: string | null;
}

interface ActionResult {
  deliverable_type: string;
  title: string;
  content: string;
  follow_up_actions?: ActionItem[];
  notes?: string;
  executed_at: string;
}

interface SavedItem {
  id: string;
  title: string;
  source: string;
  sourceIcon: string;
  category: SaveCategory;
  summary: string;
  actions: ActionItem[];
  status: ActionStatus;
  timestamp: string;
  aiInsight: string;
  originalContent?: string;
  results?: ActionResult[];
}

// ─── Category Config ─────────────────────────────────────────────────────────

const categoryConfig: Record<SaveCategory, { icon: typeof Zap; color: string; bg: string }> = {
  tool:        { icon: Wrench,     color: "text-amber-400",   bg: "bg-amber-950/40 border-amber-400/20" },
  idea:        { icon: Lightbulb,  color: "text-violet-400",  bg: "bg-violet-950/40 border-violet-400/20" },
  recipe:      { icon: Flame,      color: "text-orange-400",  bg: "bg-orange-950/40 border-orange-400/20" },
  article:     { icon: BookOpen,   color: "text-sky-400",     bg: "bg-sky-950/40 border-sky-400/20" },
  product:     { icon: ShoppingCart, color: "text-emerald-400", bg: "bg-emerald-950/40 border-emerald-400/20" },
  tutorial:    { icon: Play,       color: "text-rose-400",    bg: "bg-rose-950/40 border-rose-400/20" },
  strategy:    { icon: TrendingUp, color: "text-cyan-400",    bg: "bg-cyan-950/40 border-cyan-400/20" },
  inspiration: { icon: Sparkles,   color: "text-pink-400",    bg: "bg-pink-950/40 border-pink-400/20" },
};

const statusConfig: Record<ActionStatus, { label: string; color: string }> = {
  new:         { label: "New",         color: "bg-amber-950/60 text-amber-400 border-amber-400/30" },
  in_progress: { label: "In Progress", color: "bg-sky-950/60 text-sky-400 border-sky-400/30" },
  done:        { label: "Done",        color: "bg-emerald-950/60 text-emerald-400 border-emerald-400/30" },
  archived:    { label: "Archived",    color: "bg-zinc-800/60 text-zinc-500 border-zinc-600/30" },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function loadItems(): Promise<SavedItem[]> {
  try { const r = await (window as any).storage?.get(STORAGE_KEY); return r?.value ? JSON.parse(r.value) : []; }
  catch { return []; }
}
async function persistItems(items: SavedItem[]) {
  try { await (window as any).storage?.set(STORAGE_KEY, JSON.stringify(items)); } catch {}
}
function detectInputType(t: string): "url" | "text" { return /https?:\/\/[^\s]+/.test(t.trim()) ? "url" : "text"; }
function extractUrl(t: string): string | null { const m = t.match(/https?:\/\/[^\s]+/); return m ? m[0] : null; }
function timeAgo(iso: string): string {
  const d = Date.now() - new Date(iso).getTime();
  const m = Math.floor(d / 60000), h = Math.floor(m / 60), dy = Math.floor(h / 24);
  if (m < 1) return "Just now"; if (m < 60) return `${m}m ago`; if (h < 24) return `${h}h ago`;
  if (dy < 7) return `${dy}d ago`; return new Date(iso).toLocaleDateString();
}

// ─── API Calls ───────────────────────────────────────────────────────────────

async function processContent(content: string): Promise<SavedItem | null> {
  try {
    const res = await fetch(PROCESS_WEBHOOK, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    });
    if (!res.ok) throw new Error(`${res.status}`);
    const data = await res.json();
    if (data.success === false) throw new Error(data.error);
    return {
      id: data.id || Date.now().toString(),
      title: data.title || "Untitled", source: data.source || "Unknown",
      sourceIcon: data.sourceIcon || "🔗", category: data.category || "idea",
      summary: data.summary || "", status: "new",
      actions: (data.actions || []).map((a: any) => ({ label: a.label || "View", type: a.type || "navigate", url: a.url || null })),
      timestamp: new Date().toISOString(), aiInsight: data.aiInsight || "",
      originalContent: content, results: [],
    };
  } catch (err) { console.error("Process error:", err); return null; }
}

async function executeAction(item: SavedItem, action: ActionItem): Promise<ActionResult | null> {
  try {
    const res = await fetch(EXECUTE_WEBHOOK, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        context: `Title: ${item.title}\nCategory: ${item.category}\nSummary: ${item.summary}\nOriginal: ${item.originalContent || item.summary}`,
        action_label: action.label,
        action_type: action.type,
      }),
    });
    if (!res.ok) throw new Error(`${res.status}`);
    const data = await res.json();
    if (data.success === false) throw new Error(data.error);
    return {
      deliverable_type: data.deliverable_type || "text",
      title: data.title || "Result",
      content: data.content || "",
      follow_up_actions: data.follow_up_actions || [],
      notes: data.notes || "",
      executed_at: new Date().toISOString(),
    };
  } catch (err) { console.error("Execute error:", err); return null; }
}

// ─── Processing Animation ────────────────────────────────────────────────────

function ProcessingAnimation({ label }: { label: string }) {
  const [dots, setDots] = useState("");
  useEffect(() => {
    const i = setInterval(() => setDots(d => d.length >= 3 ? "" : d + "."), 500);
    return () => clearInterval(i);
  }, []);
  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-amber-400/15 bg-zinc-900/70">
      <div className="relative shrink-0">
        <div className="w-8 h-8 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
        <Sparkles className="w-3.5 h-3.5 text-amber-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
      </div>
      <span className="text-[13px] text-amber-400 font-medium">{label}{dots}</span>
    </div>
  );
}

// ─── Result Panel ────────────────────────────────────────────────────────────

function ResultPanel({ result, onClose }: { result: ActionResult; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    navigator.clipboard.writeText(result.content).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }
  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-xl flex flex-col">
      <header className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-zinc-800/50">
        <button onClick={onClose} className="flex items-center gap-1.5 text-[13px] text-zinc-400 hover:text-zinc-200 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/10 border border-amber-400/20 text-[12px] text-amber-400 hover:bg-amber-400/20 transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied!" : "Copy"}
        </button>
      </header>
      <div className="flex-1 overflow-auto">
        <div className="px-5 py-4">
          <div className="flex items-center gap-2 mb-3">
            <Badge variant="outline" className="text-[10px] bg-amber-950/50 text-amber-400 border-amber-400/20">
              {result.deliverable_type}
            </Badge>
            <span className="text-[11px] text-zinc-600">{timeAgo(result.executed_at)}</span>
          </div>
          <h2 className="text-[17px] font-semibold text-zinc-100 mb-4">{result.title}</h2>
          <div className="bg-zinc-900/80 border border-zinc-800/50 rounded-xl p-4">
            <pre className="text-[13px] text-zinc-300 leading-relaxed whitespace-pre-wrap font-sans">{result.content}</pre>
          </div>
          {result.notes && (
            <div className="mt-4 px-4 py-3 rounded-xl bg-amber-400/[0.04] border border-amber-400/10">
              <div className="flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                <p className="text-[12px] text-amber-200/70 leading-relaxed italic">{result.notes}</p>
              </div>
            </div>
          )}
          {result.follow_up_actions && result.follow_up_actions.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] text-zinc-500 uppercase tracking-wider font-medium mb-2">Next Steps</p>
              <div className="flex flex-col gap-1.5">
                {result.follow_up_actions.map((a, i) => (
                  <button key={i} className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-zinc-800/30 border border-zinc-700/30 hover:bg-zinc-800/60 transition-colors text-left">
                    <span className="text-[13px] text-zinc-300">{a.label}</span>
                    <ChevronRight className="w-4 h-4 text-zinc-600" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Action Card ─────────────────────────────────────────────────────────────

function ActionCard({
  item, onAction, onStatusChange, onDelete, expanded, onToggle, executingAction,
}: {
  item: SavedItem;
  onAction: (item: SavedItem, action: ActionItem) => void;
  onStatusChange: (id: string, status: ActionStatus) => void;
  onDelete: (id: string) => void;
  expanded: boolean;
  onToggle: () => void;
  executingAction: string | null;
}) {
  const cat = categoryConfig[item.category] || categoryConfig.idea;
  const CatIcon = cat.icon;
  const status = statusConfig[item.status];
  const actionIcons: Record<string, typeof Zap> = {
    navigate: ExternalLink, build: Zap, research: Search, purchase: ShoppingCart, save: Bookmark,
  };

  return (
    <div
      className={`rounded-xl border bg-zinc-900/70 backdrop-blur-sm overflow-hidden transition-all duration-300 cursor-pointer ${
        expanded ? "border-zinc-700/60 shadow-lg shadow-black/20" : "border-zinc-800/60 hover:border-zinc-700/50"
      }`}
      onClick={onToggle}
    >
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`shrink-0 w-8 h-8 rounded-lg ${cat.bg} border flex items-center justify-center`}>
              <CatIcon className={`w-4 h-4 ${cat.color}`} />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-zinc-100 truncate leading-tight">{item.title}</h3>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[11px] font-mono font-bold text-zinc-500">{item.sourceIcon}</span>
                <span className="text-[11px] text-zinc-500">{item.source}</span>
                <span className="text-[11px] text-zinc-700">·</span>
                <span className="text-[11px] text-zinc-600">{timeAgo(item.timestamp)}</span>
              </div>
            </div>
          </div>
          <Badge variant="outline" className={`shrink-0 text-[10px] px-2 py-0 h-5 font-medium ${status.color}`}>
            {status.label}
          </Badge>
        </div>
        <p className="text-[13px] text-zinc-400 leading-relaxed line-clamp-2">{item.summary}</p>
      </div>

      {expanded && (
        <div className="border-t border-zinc-800/50" onClick={(e) => e.stopPropagation()}>
          {item.aiInsight && (
            <div className="px-4 py-3 bg-gradient-to-r from-amber-400/[0.04] to-transparent border-b border-zinc-800/30">
              <div className="flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                <p className="text-[12px] text-amber-200/70 leading-relaxed italic">{item.aiInsight}</p>
              </div>
            </div>
          )}

          {/* Results count */}
          {item.results && item.results.length > 0 && (
            <div className="px-4 py-2 border-b border-zinc-800/30 bg-emerald-400/[0.03]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                <span className="text-[11px] text-emerald-400 font-medium">
                  {item.results.length} result{item.results.length > 1 ? "s" : ""} generated
                </span>
              </div>
            </div>
          )}

          <div className="p-3 flex flex-col gap-1.5">
            {item.actions.map((action, idx) => {
              const ActionIcon = actionIcons[action.type] || Zap;
              const isPrimary = idx === 0;
              const isExecuting = executingAction === `${item.id}-${idx}`;

              return (
                <button
                  key={idx}
                  onClick={() => !isExecuting && onAction(item, action)}
                  disabled={isExecuting}
                  className={`group w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border transition-all duration-200 text-left ${
                    isExecuting
                      ? "bg-sky-400/10 border-sky-400/20 cursor-wait"
                      : isPrimary
                      ? "bg-amber-400/10 border-amber-400/20 hover:bg-amber-400/20 hover:border-amber-400/35"
                      : "bg-zinc-800/30 border-zinc-700/30 hover:bg-zinc-800/60 hover:border-zinc-600/40"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {isExecuting ? (
                      <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin" />
                    ) : (
                      <ActionIcon className={`w-3.5 h-3.5 ${isPrimary ? "text-amber-400" : "text-zinc-500"}`} />
                    )}
                    <span className={`text-[13px] font-medium ${
                      isExecuting ? "text-sky-300" : isPrimary ? "text-amber-300" : "text-zinc-300"
                    }`}>
                      {isExecuting ? "Executing..." : action.label}
                    </span>
                  </div>
                  {!isExecuting && (
                    <ChevronRight className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 ${
                      isPrimary ? "text-amber-400/50" : "text-zinc-600"
                    }`} />
                  )}
                </button>
              );
            })}
          </div>

          <div className="px-3 pb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {item.status !== "done" && (
                <button onClick={() => onStatusChange(item.id, "done")}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] text-emerald-400/70 hover:text-emerald-400 hover:bg-emerald-400/10 transition-colors">
                  <CheckCircle2 className="w-3 h-3" /> Mark done
                </button>
              )}
              {item.status === "done" && (
                <button onClick={() => onStatusChange(item.id, "new")}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] text-amber-400/70 hover:text-amber-400 hover:bg-amber-400/10 transition-colors">
                  <RefreshCw className="w-3 h-3" /> Reopen
                </button>
              )}
              <button onClick={() => onStatusChange(item.id, "archived")}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] text-zinc-500 hover:text-zinc-400 hover:bg-zinc-800/50 transition-colors">
                <Archive className="w-3 h-3" /> Archive
              </button>
            </div>
            <button onClick={() => onDelete(item.id)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] text-red-400/50 hover:text-red-400 hover:bg-red-400/10 transition-colors">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {!expanded && item.status === "new" && item.actions.length > 0 && (
        <div className="px-4 pb-3">
          <div className="flex items-center gap-1.5 text-[11px] text-amber-400/50">
            <Zap className="w-3 h-3" />
            <span>{item.actions.length} actions available</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="text-center py-16 px-6">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400/10 to-orange-500/10 border border-amber-400/10 flex items-center justify-center mx-auto mb-5">
        <Zap className="w-7 h-7 text-amber-400/50" />
      </div>
      <h3 className="text-[16px] font-semibold text-zinc-300 mb-2">No saves yet</h3>
      <p className="text-[13px] text-zinc-500 leading-relaxed max-w-[260px] mx-auto mb-6">
        Tap <span className="text-amber-400 font-medium">+</span> to save your first link or idea. AI will turn it into an action card.
      </p>
      <div className="flex flex-col gap-2 max-w-[240px] mx-auto">
        {[
          { icon: Link2, text: "Paste a URL from any platform" },
          { icon: MessageSquare, text: "Describe something you saw" },
          { icon: Image, text: "Screenshot support coming soon" },
        ].map((item, i) => (
          <div key={i} className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-zinc-800/20 border border-zinc-800/30">
            <item.icon className="w-3.5 h-3.5 text-zinc-600" />
            <span className="text-[12px] text-zinc-500">{item.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main App ────────────────────────────────────────────────────────────────

export default function App() {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("all");
  const [showAdd, setShowAdd] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInput, setLastInput] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);
  const [executingAction, setExecutingAction] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<ActionResult | null>(null);

  useEffect(() => {
    loadItems().then((loaded) => { setItems(loaded); setIsLoaded(true); });
  }, []);

  useEffect(() => { if (isLoaded) persistItems(items); }, [items, isLoaded]);

  const filteredItems = items.filter((item) => {
    if (item.status === "archived" && activeTab !== "archived") return false;
    const matchesTab =
      activeTab === "all" ? item.status !== "archived"
      : activeTab === "new" ? item.status === "new"
      : activeTab === "done" ? item.status === "done"
      : activeTab === "archived" ? item.status === "archived" : true;
    const matchesSearch = !searchQuery ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.summary.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const stats = {
    total: items.filter(i => i.status !== "archived").length,
    new: items.filter(i => i.status === "new").length,
    done: items.filter(i => i.status === "done").length,
  };

  const handleAction = useCallback(async (item: SavedItem, action: ActionItem) => {
    // Navigate actions — just open the URL
    if (action.type === "navigate" && action.url) {
      window.open(action.url, "_blank", "noopener");
      return;
    }

    // Build/research/save actions — execute via AI
    if (action.type === "build" || action.type === "research") {
      const actionKey = `${item.id}-${item.actions.indexOf(action)}`;
      setExecutingAction(actionKey);

      const result = await executeAction(item, action);

      if (result) {
        setItems(prev => prev.map(i =>
          i.id === item.id
            ? { ...i, status: "in_progress" as ActionStatus, results: [...(i.results || []), result] }
            : i
        ));
        setActiveResult(result);
      } else {
        setError("Couldn't execute action. Make sure the Execute Action workflow is active in n8n.");
      }

      setExecutingAction(null);
      return;
    }

    // Save/purchase — just update status
    setItems(prev => prev.map(i =>
      i.id === item.id ? { ...i, status: "in_progress" as ActionStatus } : i
    ));
  }, []);

  const handleStatusChange = useCallback((id: string, status: ActionStatus) => {
    setItems(prev => prev.map(i => i.id === id ? { ...i, status } : i));
  }, []);

  const handleDelete = useCallback((id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
    setExpandedId(null);
  }, []);

  async function handleAddSave() {
    if (!inputValue.trim()) return;
    const content = inputValue.trim();
    setLastInput(content);
    setIsProcessing(true);
    setShowAdd(false);
    setInputValue("");
    setError(null);

    const result = await processContent(content);

    if (result) {
      setItems(prev => [result, ...prev]);
      setExpandedId(result.id);
    } else {
      setError("Couldn't reach the AI backend. Make sure the Process Save workflow is active and your OpenRouter key is set.");
      const fallback: SavedItem = {
        id: Date.now().toString(),
        title: detectInputType(content) === "url" ? extractUrl(content) || "Saved Link" : content.slice(0, 60),
        source: detectInputType(content) === "url" ? "Link" : "Manual",
        sourceIcon: detectInputType(content) === "url" ? "🔗" : "✏️",
        category: "idea", summary: content, actions: detectInputType(content) === "url" && extractUrl(content)
          ? [{ label: "Open link", type: "navigate" as const, url: extractUrl(content) }] : [],
        status: "new", timestamp: new Date().toISOString(), aiInsight: "", originalContent: content,
      };
      setItems(prev => [fallback, ...prev]);
      setExpandedId(fallback.id);
    }
    setIsProcessing(false);
  }

  const inputType = detectInputType(inputValue);

  // Result overlay
  if (activeResult) {
    return <ResultPanel result={activeResult} onClose={() => setActiveResult(null)} />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 max-w-md mx-auto relative">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[500px] h-[250px] bg-amber-500/[0.03] rounded-full blur-[100px]" />
      </div>

      <header className="sticky top-0 z-30 bg-zinc-950/85 backdrop-blur-2xl border-b border-zinc-800/40">
        <div className="px-5 pt-5 pb-3">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 via-orange-400 to-orange-500 flex items-center justify-center shadow-md shadow-amber-500/20">
                <Zap className="w-5 h-5 text-zinc-950" strokeWidth={2.5} />
              </div>
              <div>
                <h1 className="text-[18px] font-bold tracking-tight leading-none">SaveSpark</h1>
                <p className="text-[10px] text-zinc-500 font-medium tracking-[0.15em] uppercase mt-0.5">Save · Spark · Do</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setShowSearch(!showSearch)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${showSearch ? "bg-amber-400/10 text-amber-400" : "bg-zinc-800/40 text-zinc-400 hover:bg-zinc-800/70"}`}>
                <Search className="w-4 h-4" />
              </button>
              <button className="w-8 h-8 rounded-lg bg-zinc-800/40 flex items-center justify-center text-zinc-400 hover:bg-zinc-800/70 transition-colors">
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showSearch && (
            <div className="mb-3 relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input value={searchQuery} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
                placeholder="Search saves..." className="pl-9 bg-zinc-800/40 border-zinc-700/40 text-sm h-9 placeholder:text-zinc-600 focus-visible:ring-amber-400/30" autoFocus />
              {searchQuery && (
                <button onClick={() => { setSearchQuery(""); setShowSearch(false); }} className="absolute right-3 top-1/2 -translate-y-1/2">
                  <X className="w-3.5 h-3.5 text-zinc-500" />
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-5 mb-3">
            <div className="flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-zinc-500" />
              <span className="text-[12px] text-zinc-500"><span className="text-zinc-200 font-semibold">{stats.total}</span> saved</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400/60" />
              <span className="text-[12px] text-zinc-500"><span className="text-amber-400 font-semibold">{stats.new}</span> new</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400/60" />
              <span className="text-[12px] text-zinc-500"><span className="text-emerald-400 font-semibold">{stats.done}</span> done</span>
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="bg-zinc-800/30 border border-zinc-700/20 h-8 p-0.5 w-full">
              <TabsTrigger value="all" className="text-[12px] h-7 data-[state=active]:bg-zinc-700/80 data-[state=active]:text-zinc-100 data-[state=active]:shadow-none flex-1 font-medium">All</TabsTrigger>
              <TabsTrigger value="new" className="text-[12px] h-7 data-[state=active]:bg-zinc-700/80 data-[state=active]:text-amber-400 data-[state=active]:shadow-none flex-1 font-medium">New</TabsTrigger>
              <TabsTrigger value="done" className="text-[12px] h-7 data-[state=active]:bg-zinc-700/80 data-[state=active]:text-emerald-400 data-[state=active]:shadow-none flex-1 font-medium">Done</TabsTrigger>
              <TabsTrigger value="archived" className="text-[12px] h-7 data-[state=active]:bg-zinc-700/80 data-[state=active]:text-zinc-400 data-[state=active]:shadow-none flex-1 font-medium">Archive</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </header>

      {error && (
        <div className="mx-5 mt-4 rounded-xl border border-red-500/20 bg-red-950/30 p-3.5 flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-[13px] text-red-300 leading-relaxed">{error}</p>
            <button onClick={() => setError(null)} className="text-[12px] text-zinc-500 hover:text-zinc-400 mt-2">Dismiss</button>
          </div>
        </div>
      )}

      {isProcessing && (
        <div className="px-5 pt-4 relative z-10">
          <ProcessingAnimation label="AI is analyzing your save" />
        </div>
      )}

      <main className="px-5 pt-4 pb-28 flex flex-col gap-3 relative z-10">
        {filteredItems.length === 0 && !isProcessing && isLoaded && <EmptyState />}
        {filteredItems.map(item => (
          <ActionCard key={item.id} item={item} onAction={handleAction}
            onStatusChange={handleStatusChange} onDelete={handleDelete}
            expanded={expandedId === item.id} executingAction={executingAction}
            onToggle={() => setExpandedId(expandedId === item.id ? null : item.id)} />
        ))}
      </main>

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogTrigger asChild>
          <button className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-400 to-orange-500 shadow-lg shadow-amber-500/25 flex items-center justify-center hover:shadow-amber-500/35 hover:scale-105 active:scale-95 transition-all">
            <Plus className="w-6 h-6 text-zinc-950" strokeWidth={2.5} />
          </button>
        </DialogTrigger>
        <DialogContent className="bg-zinc-900 border-zinc-800 max-w-[380px] rounded-2xl p-0 gap-0 [&>button]:hidden">
          <div className="p-5 pb-3">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-base font-semibold text-zinc-100">New Save</h2>
              <button onClick={() => setShowAdd(false)} className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-zinc-800 transition-colors">
                <X className="w-4 h-4 text-zinc-500" />
              </button>
            </div>
            <p className="text-[12px] text-zinc-500 mb-4">Paste a link or describe what you want to save</p>
            {inputValue.trim() && (
              <div className="flex items-center gap-1.5 mb-2">
                {inputType === "url" ? (
                  <><Link2 className="w-3 h-3 text-emerald-400" /><span className="text-[11px] text-emerald-400 font-medium">URL detected — will fetch and analyze</span></>
                ) : (
                  <><MessageSquare className="w-3 h-3 text-sky-400" /><span className="text-[11px] text-sky-400 font-medium">Description — AI will categorize and suggest actions</span></>
                )}
              </div>
            )}
            <Textarea value={inputValue} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setInputValue(e.target.value)}
              placeholder="Paste a URL, describe a post, or type what you want to remember..."
              className="bg-zinc-800/40 border-zinc-700/40 text-[14px] placeholder:text-zinc-600 min-h-[100px] resize-none mb-3 focus-visible:ring-amber-400/30" autoFocus />
            <div className="flex items-center gap-2 mb-4">
              <button onClick={() => { navigator.clipboard.readText().then(t => { if (t) setInputValue(t); }).catch(() => {}); }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800/50 border border-zinc-700/30 text-[12px] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-300 transition-colors">
                <Link2 className="w-3.5 h-3.5" /> Paste from clipboard
              </button>
            </div>
          </div>
          <div className="px-5 pb-5">
            <Button onClick={handleAddSave} disabled={!inputValue.trim()}
              className="w-full bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950 font-semibold hover:from-amber-500 hover:to-orange-600 disabled:opacity-30 h-11 shadow-md shadow-amber-500/15">
              <Sparkles className="w-4 h-4 mr-2" /> Spark It
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
