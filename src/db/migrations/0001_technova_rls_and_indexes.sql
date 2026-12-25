-- TECHNOVA Reference PostgreSQL / Supabase RLS & Constraints Migration
-- Note: In Cloud SQL runtime, access control is enforced by the Express API
-- with Firebase Auth verification and parameterized Drizzle queries.
-- When deploying directly to Supabase PostgreSQL, apply these Row Level Security policies:

-- ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Public profiles readable" ON profiles FOR SELECT USING (true);
-- CREATE POLICY "Users update own profile" ON profiles FOR UPDATE USING (auth.uid()::text = uid);

-- ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Active posts readable" ON posts FOR SELECT USING (is_removed = false);
-- CREATE POLICY "Authors manage own posts" ON posts FOR ALL USING (
--   EXISTS (SELECT 1 FROM profiles WHERE profiles.id = posts.author_id AND profiles.uid = auth.uid()::text)
-- );

-- ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Users read own notifications" ON notifications FOR SELECT USING (
--   EXISTS (SELECT 1 FROM profiles WHERE profiles.id = notifications.user_id AND profiles.uid = auth.uid()::text)
-- );

-- ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Participants access messages" ON messages FOR SELECT USING (
--   EXISTS (
--     SELECT 1 FROM conversations c
--     JOIN profiles p ON p.uid = auth.uid()::text
--     WHERE c.id = messages.conversation_id AND (c.user_one_id = p.id OR c.user_two_id = p.id)
--   )
-- );

-- ALTER TABLE reputation_transactions ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Public reputation ledger readable" ON reputation_transactions FOR SELECT USING (true);

-- ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Admins only audit logs" ON admin_audit_logs FOR SELECT USING (
--   EXISTS (SELECT 1 FROM profiles WHERE profiles.uid = auth.uid()::text AND role = 'admin')
-- );
