-- Kisan Sangwari AI Assistant Conversations, Messages & HelpTickets Schema (PostgreSQL / Supabase with RLS)
-- Authenticated users own their conversations, messages, feedback, and help tickets.
-- Guest sessions remain ephemeral and are never persisted here.

CREATE TABLE IF NOT EXISTS public.chat_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New Chat',
    language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi', 'cg')),
    district TEXT NOT NULL DEFAULT 'durg',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_conv_user_updated
    ON public.chat_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.chat_conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    tool_cards JSONB NOT NULL DEFAULT '[]'::jsonb,
    citations JSONB NOT NULL DEFAULT '[]'::jsonb,
    followups JSONB NOT NULL DEFAULT '[]'::jsonb,
    feedback TEXT CHECK (feedback IN ('up', 'down')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_msg_conv_created
    ON public.chat_messages (conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.help_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    ticket_type TEXT NOT NULL CHECK (ticket_type IN ('breakdown', 'callback')),
    booking_id TEXT,
    issue_category TEXT NOT NULL,
    description TEXT NOT NULL,
    phone TEXT,
    district TEXT NOT NULL DEFAULT 'durg',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dispatched', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Row Level Security: authenticated users read/write/delete ONLY their own rows
ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own chat_conversations" ON public.chat_conversations;
CREATE POLICY "Users manage own chat_conversations"
    ON public.chat_conversations
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own chat_messages" ON public.chat_messages;
CREATE POLICY "Users manage own chat_messages"
    ON public.chat_messages
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own help_tickets" ON public.help_tickets;
CREATE POLICY "Users read own help_tickets"
    ON public.help_tickets
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own help_tickets" ON public.help_tickets;
CREATE POLICY "Users insert own help_tickets"
    ON public.help_tickets
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);
