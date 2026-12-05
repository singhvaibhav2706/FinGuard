/**
 * FinBot chat. The backend builds a fact sheet from your records and the AI only explains it.
 * If the AI is down, the backend still answers with your key numbers (marked "Basic answer").
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Bot, Send, Trash2, User } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { Badge, PageHeader } from '../components/ui/Display';
import { EmptyState, ErrorState, Spinner } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/Modal';

const SUGGESTIONS = [
  'How much have I spent this month?',
  'Where am I spending the most?',
  'Am I on track with my budget?',
  'How does this month compare to last month?',
  'How much did I spend in the last 7 days?',
];

function Message({ m }) {
  const mine = m.role === 'user';
  return (
    <li className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${mine ? 'bg-slate-200 dark:bg-slate-700' : 'bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300'}`} aria-hidden="true">
        {mine ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </span>
      <div className={`max-w-[85%] sm:max-w-[75%] ${mine ? 'text-right' : ''}`}>
        <span className="sr-only">{mine ? 'You said' : 'FinBot said'}</span>
        <div className={`inline-block whitespace-pre-line rounded-2xl px-4 py-2.5 text-left text-sm leading-relaxed ${mine ? 'bg-brand-600 text-white' : 'bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'}`}>
          {m.content}
        </div>
        <p className="muted mt-1 flex items-center gap-2 text-[11px] sm:justify-start">
          {m.pending ? 'Sending…' : fmtDateTime(m.created_at)}
          {m.status === 'fallback' && <Badge tone="amber" className="text-[10px]">Basic answer, AI unavailable</Badge>}
        </p>
      </div>
    </li>
  );
}

export default function FinBot() {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [pending, setPending] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const listEnd = useRef(null);
  const inputRef = useRef(null);

  const history = useQuery({ queryKey: ['chat', 'history'], queryFn: () => api.get('/chatbot/history').then((r) => r.data) });
  const status = useQuery({ queryKey: ['chat-status'], queryFn: () => api.get('/chatbot/status').then((r) => r.data), staleTime: 5 * 60_000 });

  const send = useMutation({
    mutationFn: (message) => api.post('/chatbot/message', { message }).then((r) => r.data),
    onMutate: (message) => setPending({ id: 'pending', role: 'user', content: message, pending: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chat', 'history'] }),
    onError: (err, message) => {
      toast.error(errorMessage(err));
      setText(message); // give the text back so nothing is lost
    },
    onSettled: () => {
      setPending(null);
      inputRef.current?.focus();
    },
  });
  const clear = useMutation({
    mutationFn: () => api.delete('/chatbot/history'),
    onSuccess: () => { qc.setQueryData(['chat', 'history'], []); setConfirmClear(false); toast.success('Chat cleared'); },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const messages = [...(history.data || []), ...(pending ? [pending] : [])];

  useEffect(() => {
    listEnd.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages.length, send.isPending]);

  function submit(e) {
    e?.preventDefault();
    const msg = text.trim();
    if (!msg || send.isPending) return;
    setText('');
    send.mutate(msg);
  }

  return (
    <>
      <PageHeader
        title="FinBot"
        description="Ask about your spending in plain words. Answers use only your recorded numbers."
        actions={messages.length > 0 && <Button variant="ghost" onClick={() => setConfirmClear(true)}><Trash2 className="h-4 w-4" />Clear chat</Button>}
      />
      {status.data && !status.data.ai_available && (
        <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          The AI service is not configured, so FinBot gives basic answers with your key numbers.
        </p>
      )}
      <section className="card flex h-[calc(100vh-15rem)] min-h-[420px] flex-col" aria-label="Conversation with FinBot">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {history.isLoading ? <Spinner label="Loading chat" /> : history.isError ? <ErrorState error={history.error} onRetry={history.refetch} /> : messages.length === 0 ? (
            <EmptyState icon={Bot} title="Ask me anything about your money" message="I look at your expenses, income and budget, then explain them. Try one of these:"
              action={
                <div className="flex max-w-lg flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => <button key={s} type="button" className="btn-secondary btn-sm" onClick={() => send.mutate(s)}>{s}</button>)}
                </div>
              } />
          ) : (
            <ul className="space-y-4" aria-live="polite">
              {messages.map((m) => <Message key={m.id} m={m} />)}
              {send.isPending && (
                <li className="flex gap-3" role="status">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300" aria-hidden="true"><Bot className="h-4 w-4" /></span>
                  <span className="inline-flex items-center gap-1 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                    <span className="sr-only">FinBot is typing</span>
                  </span>
                </li>
              )}
            </ul>
          )}
          <div ref={listEnd} />
        </div>
        <form onSubmit={submit} className="flex items-end gap-2 border-t border-slate-200 p-3 dark:border-slate-800">
          <label htmlFor="chat-input" className="sr-only">Message FinBot</label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={1}
            className="input max-h-32 min-h-[42px] resize-none"
            placeholder="e.g. How much did I spend on food this month?"
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <Button type="submit" className="h-[42px]" disabled={!text.trim()} loading={send.isPending} aria-label="Send message">
            {!send.isPending && <Send className="h-4 w-4" />}
          </Button>
        </form>
      </section>
      <p className="muted mt-2 text-center text-xs">FinBot can make mistakes in wording; the figures it quotes come from your records. It is not financial advice.</p>
      <ConfirmDialog open={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={() => clear.mutate()} loading={clear.isPending}
        title="Clear the conversation?" message="All FinBot messages are deleted. Your financial data is not affected." confirmLabel="Clear chat" />
    </>
  );
}
