-- Kisan Sangwari Prediction History Schema (PostgreSQL / Supabase with Row Level Security)
-- Stores only metadata, inputs, outputs, model_version, and SHA-256 hash of leaf images
-- (never raw leaf photos unless user explicitly opts into storage).

CREATE TABLE IF NOT EXISTS public.prediction_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    tool_type TEXT NOT NULL CHECK (tool_type IN ('crop', 'disease', 'yield', 'equipment')),
    title TEXT NOT NULL,
    inputs JSONB NOT NULL,
    outputs JSONB NOT NULL,
    summary TEXT,
    image_sha256 TEXT,
    model_version TEXT NOT NULL DEFAULT 'unknown',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prediction_history_user_created
    ON public.prediction_history (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prediction_history_tool_type
    ON public.prediction_history (tool_type);

-- Domain-specific convenience views (crop, disease, yield, equipment)
CREATE OR REPLACE VIEW public.crop_prediction_history AS
    SELECT * FROM public.prediction_history WHERE tool_type = 'crop';

CREATE OR REPLACE VIEW public.disease_prediction_history AS
    SELECT * FROM public.prediction_history WHERE tool_type = 'disease';

CREATE OR REPLACE VIEW public.yield_prediction_history AS
    SELECT * FROM public.prediction_history WHERE tool_type = 'yield';

CREATE OR REPLACE VIEW public.equipment_prediction_history AS
    SELECT * FROM public.prediction_history WHERE tool_type = 'equipment';

-- Row Level Security: users can read, insert, and delete ONLY their own prediction rows
ALTER TABLE public.prediction_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can select own prediction_history" ON public.prediction_history;
CREATE POLICY "Users can select own prediction_history"
    ON public.prediction_history
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own prediction_history" ON public.prediction_history;
CREATE POLICY "Users can insert own prediction_history"
    ON public.prediction_history
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own prediction_history" ON public.prediction_history;
CREATE POLICY "Users can delete own prediction_history"
    ON public.prediction_history
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);
